// Game server: rooms, authoritative game state, movement relay.
// Also serves the built client (client/dist) so one deploy = whole game.
import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { createRoom, getRoom, addPlayer, removePlayer, publicPlayers, sweepEmptyRooms } from "./rooms.js";
import { applyAction, expireBeat, refreshPuzzles, positionActions, viewGame, roomIndexAtZ, ROOM_COUNT } from "../../shared/game.js";
import { BEATS, ENDINGS } from "../../shared/museum.js";
import { GUIDE_TRIGGERS } from "../../shared/guide.js";
import { SYMBOLS } from "../../shared/puzzles/index.js";
import { getGuide, aiStatus } from "./ai/gateway.js";
import { createJsonWallRepo } from "./wall.js";
import { checkMessage, cleanName } from "../../shared/moderation.js";
import { askNpc, parseNpcRequest, npcRateOk, npcIds, npcServiceReady } from "./npcs.js";

// Optional server/.env (AI_PROVIDER, AI_API_KEY, …) — real env vars win.
try { process.loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url))); } catch { /* no .env */ }

const PORT = process.env.PORT || 3001;
const app = express();
app.use(cors());
app.use(express.json({ limit: "32kb" }));
app.get("/api/health", (_, res) => res.json({ ok: true, ai: aiStatus() }));

// Solo players with a reachable server still get AI lines. The client sends its local game
// state; only validated fields are used to build the prompt.
app.post("/api/guide", async (req, res) => {
  const reqd = parseGuideRequest(req.body);
  const game = sanitizeGame(req.body?.game);
  if (!reqd || !game) return res.status(400).json({ error: "bad request" });
  const playerNames = Array.isArray(req.body.playerNames) ? req.body.playerNames.slice(0, 4).map(String) : [];
  res.json(await getGuide(reqd.trigger, game, { ...reqd, playerNames, rateKey: `solo:${req.ip}` }));
});

// ── Intelligent NPCs (museum-ai-service) ──
app.get("/api/npc", async (_, res) => res.json({ ready: await npcServiceReady(), npcs: npcIds() }));
app.post("/api/npc", async (req, res) => {
  const q = parseNpcRequest(req.body);
  if (!q) return res.status(400).json({ ok: false, error: "bad_request" });
  if (!npcRateOk(`ip:${req.ip}`)) return res.status(429).json({ ok: false, error: "rate_limited" });
  const r = await askNpc(q);
  res.status(r.ok ? 200 : 503).json(r);
});

// ── 2046 message wall ──
const wall = createJsonWallRepo(process.env.WALL_FILE || fileURLToPath(new URL("../data/wall.json", import.meta.url)));
const wallRate = new Map(); // key → last post time
const WALL_GAP_MS = 20_000;
const rateOk = (key) => {
  const now = Date.now();
  if (now - (wallRate.get(key) || 0) < WALL_GAP_MS) return false;
  wallRate.set(key, now);
  if (wallRate.size > 5000) wallRate.clear();
  return true;
};

app.get("/api/wall", async (req, res) => {
  const limit = Math.max(1, Math.min(200, parseInt(req.query.limit, 10) || 40));
  res.json({ messages: await wall.list(limit) });
});

// Solo players with a reachable server. Online games post over the socket (wall:submit),
// where the server can also check that the game really reached 2046.
app.post("/api/wall", async (req, res) => {
  const check = checkMessage(req.body?.text);
  if (!check.ok) return res.status(400).json({ error: check.error });
  if (!rateOk(`ip:${req.ip}`)) return res.status(429).json({ error: "Un message à la fois : réessayez dans quelques secondes." });
  const ending = ENDINGS[req.body?.ending] ? req.body.ending : null;
  const msg = await wall.add({ name: cleanName(req.body?.name), text: check.text, ending });
  io.emit("wall:new", msg);
  res.json({ ok: true, message: msg });
});

const dist = fileURLToPath(new URL("../../client/dist", import.meta.url));
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api|socket\.io).*/, (_, res) => res.sendFile(`${dist}/index.html`));
}

const http = createServer(app);
const io = new Server(http, { cors: { origin: "*" } });

io.on("connection", (socket) => {
  let room = null, playerId = null;

  const enter = (r, { name, playerId: wanted }, ack) => {
    room = r;
    playerId = addPlayer(r, { name, wanted, socketId: socket.id });
    socket.join(r.code);
    const changed = refreshPuzzles(r.game, roomCtx(r)); // re-deal cards, resize plates…
    ack?.({ ok: true, code: r.code, playerId, state: { game: { ...viewGame(r.game, playerId, playerIdsOf(r).length), serverNow: Date.now() }, players: publicPlayers(r) } });
    io.to(r.code).emit("room:players", publicPlayers(r));
    if (changed) broadcast(r);
  };

  socket.on("room:create", (data, ack) => enter(createRoom(), data || {}, ack));

  socket.on("room:join", (data, ack) => {
    const r = getRoom(String(data?.code || "").toUpperCase());
    if (!r) return ack?.({ ok: false, error: "Code de partie introuvable" });
    if (Object.keys(r.players).length >= 8 && !r.players[data?.playerId]) return ack?.({ ok: false, error: "Partie complète (8 max)" });
    enter(r, data, ack);
  });

  // Hot path: store latest transform only, broadcast in batches below.
  // Positions also drive the floor puzzles (plates, shards): checked here, never trusted from clients.
  socket.on("player:move", (t) => {
    if (!room || !Array.isArray(t) || t.length !== 4 || !t.every(Number.isFinite)) return;
    room.moves[playerId] = t;
    const [x, z] = t;
    const acts = positionActions(room.game, roomIndexAtZ(z), x, z, Date.now());
    for (const a of acts) runAction(room, a, playerId, true);
  });

  // Clients ASK, the server DECIDES (shared reducer = same rules as solo).
  socket.on("game:action", (action, ack) => {
    if (!room || !action || typeof action !== "object" || typeof action.type !== "string") return ack?.({ ok: false });
    const res = runAction(room, action, playerId, false);
    ack?.({ ok: res.ok, error: res.error });
  });

  // Guide lines for this room's game. One AI call per (trigger, room/beat) per game:
  // every player asking for the same moment shares the same answer.
  socket.on("guide:request", async (data, ack) => {
    if (typeof ack !== "function") return;
    const reqd = parseGuideRequest(data);
    if (!room || !reqd) return ack(null);
    const key = `${reqd.trigger}:${reqd.trigger === "beat" ? reqd.beatId : reqd.trigger === "room" ? reqd.roomIndex : ""}`;
    if (!room.guideCache.has(key)) {
      const playerNames = Object.values(room.players).map((p) => p.name);
      room.guideCache.set(key, getGuide(reqd.trigger, structuredClone(room.game), { ...reqd, playerNames, rateKey: room.code }));
    }
    ack(await room.guideCache.get(key));
  });

  // One message per player per game, only once the game reached 2046
  socket.on("wall:submit", async (data, ack) => {
    if (typeof ack !== "function") return;
    if (!room || room.game.phase !== "ENDING") return ack({ ok: false, error: "Le mur s'ouvre une fois 2046 atteint." });
    if (room.wallPosted.has(playerId)) return ack({ ok: false, error: "Vous avez déjà laissé un message pour cette partie." });
    const check = checkMessage(data?.text);
    if (!check.ok) return ack(check);
    if (!rateOk(`pid:${playerId}`)) return ack({ ok: false, error: "Un message à la fois : réessayez dans quelques secondes." });
    room.wallPosted.add(playerId);
    const msg = await wall.add({ name: cleanName(room.players[playerId]?.name), text: check.text, ending: room.game.ending });
    io.emit("wall:new", msg);
    ack({ ok: true, message: msg });
  });

  // ── Phone chrono-device (optional companion, /device?room=CODE&pid=ID) ──
  // A device is bound to one player's seat. It sends sensor events and receives commands.
  let device = null; // { room, pid, lastShake }
  socket.on("device:join", (data, ack) => {
    const code = typeof data?.code === "string" ? data.code.toUpperCase().slice(0, 8) : "";
    const pid = typeof data?.pid === "string" ? data.pid.slice(0, 64) : "";
    const r = getRoom(code);
    if (!r || !r.players[pid]) return ack?.({ ok: false, error: "Partie ou joueur introuvable. Scannez à nouveau le QR code." });
    device = { room: r, pid, lastShake: 0 };
    r.devices.set(socket.id, pid);
    socket.join(`${r.code}:dev`);
    ack?.({ ok: true, name: r.players[pid].name, color: r.players[pid].color });
    io.to(r.code).emit("device:paired", { pid, count: devicesOf(r, pid) });
    sendDeviceState(r, socket.id, pid);
  });

  socket.on("device:sensor", (data) => {
    if (!device || data?.kind !== "shake") return;
    const now = Date.now();
    if (now - device.lastShake < 1000) return; // 1 s debounce
    device.lastShake = now;
    if (!device.room.players[device.pid]) return;
    runAction(device.room, { type: "device:sensor", kind: "shake" }, device.pid, true);
  });

  socket.on("disconnect", () => {
    if (device) {
      device.room.devices.delete(socket.id);
      io.to(device.room.code).emit("device:paired", { pid: device.pid, count: devicesOf(device.room, device.pid) });
    }
    if (!room) return;
    removePlayer(room, playerId, socket.id);
    io.to(room.code).emit("room:players", publicPlayers(room));
    if (Object.keys(room.players).length && refreshPuzzles(room.game, roomCtx(room))) broadcast(room);
  });
});

const playerIdsOf = (room) => Object.keys(room.players);
const roomCtx = (room, trusted = false) => {
  const playerIds = playerIdsOf(room);
  return { playerIds, playerCount: playerIds.length, now: Date.now(), trusted, positions: room.moves };
};

// trusted = server-internal (position checks, phone sensors). Client actions are never trusted.
function runAction(room, action, playerId, trusted) {
  const res = applyAction(room.game, action, playerId, roomCtx(room, trusted));
  if (res.ok && !(res.quiet && !res.events.length)) broadcast(room, res.events);
  return res;
}

// Push the new state + events to a room, and keep the beat vote timer in sync.
function broadcast(room, events = []) {
  if (events.some((e) => e.type === "game:restart")) { room.guideCache.clear(); room.wallPosted.clear(); }
  // each player gets their own view (the decoder sequence is secret to its listener)
  const ids = playerIdsOf(room);
  for (const id of ids) io.to(room.players[id].socketId).emit("game:state", { ...viewGame(room.game, id, ids.length), serverNow: Date.now() });
  for (const e of events) io.to(room.code).emit("game:event", e);
  syncRescueTimer(room);
  syncDevices(room, events);
  const pb = room.game.pendingBeat;
  if (pb?.deadline && room.beatTimer?.beatId !== pb.beatId) {
    clearTimeout(room.beatTimer?.id);
    const id = setTimeout(() => {
      room.beatTimer = null;
      const res = expireBeat(room.game, pb.beatId, roomCtx(room));
      if (res.ok) broadcast(room, res.events);
    }, Math.max(0, pb.deadline - Date.now()) + 50);
    room.beatTimer = { beatId: pb.beatId, id };
  } else if (!pb && room.beatTimer) {
    clearTimeout(room.beatTimer.id);
    room.beatTimer = null;
  }
}

const devicesOf = (room, pid) => [...room.devices.values()].filter((p) => p === pid).length;

// What a phone shows: phase, rescue countdown, and the decoder signal for its listener only.
function deviceState(room, pid) {
  const g = room.game;
  const rescue = g.rooms[3].puzzle;
  const dec = g.rooms[1].puzzle;
  const clue = dec.status === "active" && dec.data && (dec.data.viewer === pid || playerIdsOf(room).length <= 1)
    ? dec.data.seq.map((i) => SYMBOLS[i].name) : null;
  return {
    phase: g.phase,
    ending: g.ending,
    rescue: rescue.status === "active" && rescue.data?.deadline
      ? { deadline: rescue.data.deadline, left: 3 - rescue.data.extensions, shards: rescue.data.collected.filter(Boolean).length }
      : null,
    clue,
    serverNow: Date.now()
  };
}
const sendDeviceState = (room, socketId, pid) => io.to(socketId).emit("device:state", deviceState(room, pid));

// Push state to paired phones, plus haptic/visual commands for key moments.
function syncDevices(room, events) {
  if (!room.devices.size) return;
  for (const [sid, pid] of room.devices) sendDeviceState(room, sid, pid);
  const to = io.to(`${room.code}:dev`);
  for (const e of events) {
    if (e.type === "collapse") to.emit("device:command", { kind: "alert", vibrate: [400, 150, 400, 150, 800] });
    else if (e.type === "puzzle:solved") to.emit("device:command", { kind: "pulse", vibrate: [80, 60, 80] });
    else if (e.type === "puzzle:update" && e.result === "start") to.emit("device:command", { kind: "alert", vibrate: [300, 100, 300] });
    else if (e.type === "puzzle:update" && e.result === "extend") to.emit("device:command", { kind: "pulse", vibrate: [120] });
    else if (e.type === "ending:reveal") to.emit("device:command", { kind: "ending", vibrate: [100, 80, 100, 80, 300] });
  }
}

// The rescue countdown ends on the server too (nobody needs to be in the room for it to expire).
function syncRescueTimer(room) {
  const pz = room.game.rooms[3]?.puzzle;
  const deadline = pz?.status === "active" ? pz.data?.deadline : null;
  if (room.rescueTimer?.deadline === deadline) return;
  clearTimeout(room.rescueTimer?.id);
  room.rescueTimer = null;
  if (!deadline) return;
  const id = setTimeout(() => {
    room.rescueTimer = null;
    runAction(room, { type: "puzzle:action", roomIndex: 3, action: "expire" }, "timeout", true);
  }, Math.max(0, deadline - Date.now()) + 50);
  room.rescueTimer = { deadline, id };
}

function parseGuideRequest(d) {
  if (!d || typeof d !== "object" || !GUIDE_TRIGGERS.includes(d.trigger)) return null;
  const roomIndex = Number.isInteger(d.roomIndex) && d.roomIndex >= 0 && d.roomIndex < ROOM_COUNT ? d.roomIndex : 0;
  if (d.trigger === "beat" && !BEATS[d.beatId]) return null;
  return { trigger: d.trigger, roomIndex, beatId: d.trigger === "beat" ? d.beatId : undefined };
}

// Rebuild a game object from untrusted input, keeping only known, typed fields.
function sanitizeGame(g) {
  if (!g || typeof g !== "object") return null;
  const n = (v) => (Number.isFinite(v) ? v : 0);
  const choices = (Array.isArray(g.choices) ? g.choices : []).slice(0, 10)
    .filter((c) => BEATS[c?.beatId]?.options.some((o) => o.id === c.optionId))
    .map((c) => ({ beatId: c.beatId, optionId: c.optionId }));
  return {
    phase: ["PAST", "COLLAPSE", "RESCUE", "ENDING"].includes(g.phase) ? g.phase : "PAST",
    choices,
    scores: { trust: n(g.scores?.trust), chaos: n(g.scores?.chaos), rescued: n(g.scores?.rescued) },
    ending: ENDINGS[g.ending] ? g.ending : null
  };
}

// 15 Hz movement broadcast — one packet per room per tick
setInterval(() => {
  for (const r of io.sockets.adapter.rooms.keys()) {
    const room = getRoom(r);
    if (room && room.dirty()) io.to(r).volatile.emit("players:moves", room.moves);
  }
}, 66);
setInterval(sweepEmptyRooms, 60_000);

http.listen(PORT, () => {
  const ai = aiStatus();
  console.log(`Archives 2046 server on :${PORT} — AI guide: ${ai.provider}${ai.model ? ` (${ai.model}, ${ai.timeoutMs} ms)` : " (scripted lines only)"}`);
});
