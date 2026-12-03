// Game server: rooms, authoritative game state, movement relay.
// Also serves the built client (client/dist) so one deploy = whole game.
import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { createRoom, getRoom, addPlayer, removePlayer, publicPlayers, sweepEmptyRooms } from "./rooms.js";
import { applyAction, expireBeat } from "../../shared/game.js";

const PORT = process.env.PORT || 3001;
const app = express();
app.use(cors());
app.get("/api/health", (_, res) => res.json({ ok: true }));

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
    ack?.({ ok: true, code: r.code, playerId, state: { game: r.game, players: publicPlayers(r) } });
    io.to(r.code).emit("room:players", publicPlayers(r));
  };

  socket.on("room:create", (data, ack) => enter(createRoom(), data || {}, ack));

  socket.on("room:join", (data, ack) => {
    const r = getRoom(String(data?.code || "").toUpperCase());
    if (!r) return ack?.({ ok: false, error: "Code de partie introuvable" });
    if (Object.keys(r.players).length >= 8 && !r.players[data?.playerId]) return ack?.({ ok: false, error: "Partie complète (8 max)" });
    enter(r, data, ack);
  });

  // Hot path: store latest transform only, broadcast in batches below.
  socket.on("player:move", (t) => {
    if (!room || !Array.isArray(t) || t.length !== 4 || !t.every(Number.isFinite)) return;
    room.moves[playerId] = t;
  });

  // Clients ASK, the server DECIDES (shared reducer = same rules as solo).
  socket.on("game:action", (action, ack) => {
    if (!room || !action || typeof action !== "object" || typeof action.type !== "string") return ack?.({ ok: false });
    const ctx = { playerCount: Object.keys(room.players).length, now: Date.now() };
    const res = applyAction(room.game, action, playerId, ctx);
    ack?.({ ok: res.ok, error: res.error });
    if (res.ok) broadcast(room, res.events);
  });

  socket.on("disconnect", () => {
    if (!room) return;
    removePlayer(room, playerId, socket.id);
    io.to(room.code).emit("room:players", publicPlayers(room));
  });
});

// Push the new state + events to a room, and keep the beat vote timer in sync.
function broadcast(room, events = []) {
  io.to(room.code).emit("game:state", room.game);
  for (const e of events) io.to(room.code).emit("game:event", e);
  const pb = room.game.pendingBeat;
  if (pb?.deadline && room.beatTimer?.beatId !== pb.beatId) {
    clearTimeout(room.beatTimer?.id);
    const id = setTimeout(() => {
      room.beatTimer = null;
      const res = expireBeat(room.game, pb.beatId);
      if (res.ok) broadcast(room, res.events);
    }, Math.max(0, pb.deadline - Date.now()) + 50);
    room.beatTimer = { beatId: pb.beatId, id };
  } else if (!pb && room.beatTimer) {
    clearTimeout(room.beatTimer.id);
    room.beatTimer = null;
  }
}

// 15 Hz movement broadcast — one packet per room per tick
setInterval(() => {
  for (const r of io.sockets.adapter.rooms.keys()) {
    const room = getRoom(r);
    if (room && room.dirty()) io.to(r).volatile.emit("players:moves", room.moves);
  }
}, 66);
setInterval(sweepEmptyRooms, 60_000);

http.listen(PORT, () => console.log(`Archives 2046 server on :${PORT}`));
