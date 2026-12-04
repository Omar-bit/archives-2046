// Network layer. The rest of the app only calls: startSolo, startOnline, dispatch, sendMove, leave.
// Solo mode runs the SAME shared reducer locally, so every feature works offline.
import { unlockLetter, resetLetterVisit } from "../game/letters.js";
import { io } from "socket.io-client";
import { applyAction, createGameState, positionActions, reachableRoom } from "@shared/game.js";
import { MUSEUM, BEATS, ENDINGS } from "@shared/museum.js";
import { scriptedGuide, defaultMood } from "@shared/guide.js";
import { checkMessage, cleanName } from "@shared/moderation.js";
import { useStore } from "../state/store.js";
import { input, remoteTransforms } from "../state/input.js";
import { EXPEDITIONS } from "@shared/expeditions.js";
import { playerPos } from "../world/targets.js";
import { sfx } from "../audio/sfx.js";
import { award, breakCombo, banner, oracle, resetRun } from "../game/progress.js";

// Cinematics live with the 3D bundle (lazy): load on demand, never block the game.
export function cinema(id, params = {}, onEnd = null) {
  import("../world/cinematic.js").then((m) => m.playCinematic(id, params, onEnd)).catch(() => onEnd?.());
}

let socket = null;
let clockOffset = 0; // server clock − local clock (puzzle deadlines are in server time)
export const serverTime = () => Date.now() + clockOffset;
const takeState = ({ serverNow, ...game }) => {
  if (Number.isFinite(serverNow)) clockOffset = serverNow - Date.now();
  return game;
};

export function serverUrl() {
  if (import.meta.env.VITE_SERVER_URL) return import.meta.env.VITE_SERVER_URL;
  const { protocol, hostname, port, origin } = window.location;
  // Dev: Vite on 5173, server on 3001. Prod: the server serves the client (same origin).
  return port === "5173" ? `${protocol}//${hostname}:3001` : origin;
}

const SAVE_KEY = "a2046:expedition:v1";
export function savedCampaign() {
  try {
    const save = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (save?.version === 1 && save.game?.rooms?.length === 5 && save.game?.expeditions?.length === 4 && save.game?.doors?.length === 4) return save;
  } catch { /* unavailable storage or invalid save: new game remains available */ }
  return null;
}
export function startSolo(name, resume = false) {
  resetRun();
  leave();
  useStore.setState({
    mode: "solo", myId: "solo", roomCode: null, connected: false,
    name, game: createGameState(["solo"]), players: { solo: { name, color: "#38bdf8" } },
    screen: "game", currentRoom: 0, ...FRESH_UI
  });
  const saved = resume && savedCampaign();
  if (saved) {
    const room = reachableRoom(saved.game);
    useStore.setState({ game: saved.game, currentRoom: room, expedition: room < 4 ? room : null });
  }
  input.respawn = true;
  if (saved) onEnterRoom(reachableRoom(saved.game));
  else cinema("intro", {}, () => onEnterRoom(0));
  loadWall();
}

// Local UI flags reset at every (re)start
const FRESH_UI = { expedition: null, encounter: null, cinematic: null,  wallPosted: false, phonePaired: 0, showDevice: false, puzzlePanel: null, wrongFlash: null, alert: 0, endingOpen: false, epiloguePlayed: false, beatEndsAt: null, plaque: null, visitedRooms: [], guideMood: "warm" };

export function startOnline(name, code = null) {
  resetRun();
  leave();
  return new Promise((resolve, reject) => {
    socket = io(serverUrl(), { transports: ["websocket"], timeout: 4000, reconnectionAttempts: 3 });
    const fail = (err) => { reject(err); leave(); };
    socket.once("connect_error", () => fail(new Error("Serveur injoignable")));

    socket.on("connect", () => {
      const playerId = localStorage.getItem("a2046:pid") || undefined;
      socket.emit(code ? "room:join" : "room:create", { name, code, playerId }, (res) => {
        if (!res?.ok) return fail(new Error(res?.error || "Impossible de rejoindre"));
        localStorage.setItem("a2046:pid", res.playerId);
        useStore.setState({
          mode: "online", myId: res.playerId, roomCode: res.code, connected: true,
          name, game: takeState(res.state.game), players: res.state.players, screen: "game", currentRoom: 0, ...FRESH_UI
        });
        cinema("intro", {}, () => onEnterRoom(0));
        loadWall();
        resolve(res.code);
      });
    });

    socket.on("room:players", (players) => {
      useStore.setState({ players });
      for (const id of remoteTransforms.keys()) if (!players[id]) remoteTransforms.delete(id);
    });
    socket.on("players:moves", (moves) => {
      const me = useStore.getState().myId;
      for (const [id, t] of Object.entries(moves)) if (id !== me) remoteTransforms.set(id, t);
    });
    socket.on("game:state", (game) => useStore.setState({ game: takeState(game) }));
    socket.on("game:event", (event) => handleEvent(event));
    socket.on("wall:new", (msg) => addWallMessage(msg));
    socket.on("device:paired", ({ pid, count }) => {
      const store = useStore.getState();
      if (pid !== store.myId) return;
      if (count > store.phonePaired) store.showToast("Chrono-dispositif relié.");
      useStore.setState({ phonePaired: count });
    });
    socket.on("disconnect", () => useStore.setState({ connected: false }));
  });
}

export function leave() {
  guideEpoch++;
  if (socket) { socket.removeAllListeners(); socket.disconnect(); socket = null; }
  remoteTransforms.clear();
  clockOffset = 0;
}

// Every gameplay action goes through here. Clients ASK, the authority DECIDES.
// trusted: position-driven actions computed by the local authority (solo only; online the
// server derives them itself from player:move).
export function dispatch(action, { trusted = false } = {}) {
  const store = useStore.getState();
  if (store.mode === "online" && socket) {
    if (trusted) return;
    socket.emit("game:action", action, (res) => {
      if (!res?.ok && res?.error) store.showToast(res.error);
    });
    return;
  }
  const game = structuredClone(store.game);
  const res = applyAction(game, action, "solo", { playerIds: ["solo"], now: Date.now(), trusted, positions: { solo: [playerPos.x, playerPos.z] } });
  if (!res.ok) return trusted || store.showToast(res.error);
  if (res.quiet && !res.events.length) return;
  useStore.setState({ game });
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 1, game, savedAt: Date.now() })); } catch { /* storage is optional */ }
  for (const e of res.events) handleEvent(e);
}

// Solo: the client is the authority, so it runs the floor checks (plates, shards) and the
// rescue countdown itself, ~10 times per second. Called by the Player every frame.
let lastTick = 0;
export function localTick(x, z, room) {
  const store = useStore.getState();
  if (store.mode !== "solo") return;
  const now = Date.now();
  if (now - lastTick < 100) return;
  lastTick = now;
  for (const a of positionActions(store.game, room, x, z, now)) dispatch(a, { trusted: true });
  const r = useStore.getState().game.rooms[3]?.puzzle;
  if (r?.status === "active" && r.data?.deadline && now >= r.data.deadline) {
    dispatch({ type: "puzzle:action", roomIndex: 3, action: "expire" }, { trusted: true });
  }
}

let lastMove = 0;
export function sendMove(x, z, yaw, room) {
  if (!socket) return;
  const now = performance.now();
  if (now - lastMove < 66) return; // ~15 Hz
  lastMove = now;
  socket.volatile.emit("player:move", [+x.toFixed(2), +z.toFixed(2), +yaw.toFixed(2), room]);
}

// Reactions to authoritative events (same in solo & online).
// The game state is always updated BEFORE its events are handled.
function handleEvent(event) {
  const store = useStore.getState();
  const game = store.game;
  switch (event.type) {
    case "expedition:update":
    case "expedition:complete": {
      store.say(event.text, event.speaker);
      sfx(event.type === "expedition:complete" ? "core" : "success");
      award(event.type === "expedition:complete" ? 800 : 250, "Mission");
      store.showToast(event.type === "expedition:complete" ? "Époque vécue · mission accomplie. Retournez aux archives." : "Objectif validé · progression sauvegardée");
      break;
    }
    case "room:restored": {
      const who = store.players[event.by]?.name;
      store.showToast(`Mémoire restaurée : ${MUSEUM.rooms[event.roomIndex].name}${who && event.by !== store.myId ? ` (par ${who})` : ""}`);
      if (game.phase === "RESCUE") useStore.setState({ alert: 0 });
      award(1000, "Noyau");
      unlockLetter(["phone", "science", "oracle", "blackout"][event.roomIndex]);
      // after the first core, ORACLE notices the Archivist
      cinema("restore", { room: event.roomIndex }, event.roomIndex === 0 ? () => cinema("awaken", {}, () => oracle("awaken", { once: false })) : null);
      break;
    }
    case "memory:revived": {
      const ex = MUSEUM.rooms[event.roomIndex].exhibits.find((e) => e.id === event.exhibitId);
      const who = store.players[event.by]?.name;
      sfx("revive");
      award(150, "Souvenir");
      store.showToast(`Souvenir ravivé : ${ex.title} (${ex.year})${who && event.by !== store.myId ? `, par ${who}` : ""}`);
      break;
    }
    case "beat:open": {
      document.exitPointerLock?.();
      useStore.setState({ beatEndsAt: event.durationMs ? Date.now() + event.durationMs : null, plaque: null });
      const beat = BEATS[event.beatId];
      store.say(beat.context, beat.speaker, null, { mood: defaultMood("beat", game, event.roomIndex), source: "script" });
      break;
    }
    case "beat:resolved": {
      const beat = BEATS[event.beatId];
      const opt = beat.options.find((o) => o.id === event.optionId);
      useStore.setState({ beatEndsAt: null });
      sfx("door");
      store.showToast(`Choix retenu : ${opt.label}${event.timedOut ? " (temps écoulé)" : ""}`);
      if (game.phase === "COLLAPSE" && event.roomIndex === 2) break; // the collapse event speaks
      const door = game.ending ? "La porte de 2046 s'ouvre." : "La porte suivante s'ouvre. Continuez.";
      requestGuide("beat", { beatId: event.beatId, roomIndex: event.roomIndex }).then((g) => {
        if (!g) return;
        store.sayItems([...guideItems(g), { text: door, speaker: g.speaker, source: "script", mood: g.mood }]);
      });
      break;
    }
    case "puzzle:update": return onPuzzleUpdate(event, store);
    case "puzzle:solved": {
      useStore.setState({ puzzlePanel: null });
      sfx("success");
      award(400, "Énigme");
      const line = SOLVED_LINES[event.roomIndex];
      const r = game.rooms[3]?.puzzle;
      const timedOut = event.roomIndex === 3 && r?.data?.timedOut;
      store.say(timedOut ? RESCUE_TIMEOUT : line, event.roomIndex === 3 ? "Votre mémoire" : "Guide", null,
        { mood: defaultMood("room", game, event.roomIndex), source: "script" });
      break;
    }
    case "collapse": return triggerCollapse();
    case "ending:reveal":
      useStore.setState({ alert: 0 });
      cinema("ending", { ending: event.ending }, () => {
        const { run, career } = useStore.getState();
        banner({ kicker: "SCORE FINAL", title: run.score.toLocaleString("fr-FR"), sub: run.score >= career.best ? "Nouveau record !" : `Record : ${career.best.toLocaleString("fr-FR")}`, style: "rank" }, 4500);
      });
      if (store.currentRoom === MUSEUM.rooms.length - 1) setTimeout(() => onEnterRoom(store.currentRoom), 6000);
      break;
    case "game:restart":
      guideEpoch++;
      resetLetterVisit();
      useStore.setState({ wallPosted: false });
      input.respawn = true;
      useStore.setState({ ...FRESH_UI, currentRoom: 0 });
      store.showToast("Une nouvelle visite commence.");
      break;
  }
}

const SOLVED_LINES = [
  "La frise est complète : le noyau de l'Ère Connectée se stabilise. Restaurez-le avec E.",
  "Signal décodé ! Le noyau des Grands Bonds répond. Restaurez-le avec E.",
  "Les plaques sont synchronisées : le noyau du Point de Bascule est accessible. Restaurez-le avec E.",
  "Assez d'éclats sauvés ! Le noyau des archives peut être reconstruit. Restaurez-le avec E."
];
const RESCUE_TIMEOUT = "Le temps est écoulé. Des souvenirs sont perdus pour toujours… mais ceux que vous avez sauvés suffisent à reconstruire le noyau. Restaurez-le avec E.";

function onPuzzleUpdate(e, store) {
  const who = e.by && e.by !== store.myId ? store.players[e.by]?.name : null;
  const by = who ? ` (${who})` : "";
  switch (`${e.roomIndex}:${e.result}`) {
    case "0:wrong":
      sfx("wrong"); breakCombo();
      useStore.setState({ wrongFlash: { id: e.exhibitId, at: performance.now() } });
      return store.showToast(`Pas encore${by} : un souvenir plus ancien doit être ravivé d'abord.`);
    case "1:wrong": sfx("wrong"); breakCombo(); return store.showToast(`Séquence incorrecte${by} : le décodeur se réinitialise.`);
    case "2:plate": sfx("lever"); return store.showToast(`Plaque ${e.plate + 1} activée${by}.`);
    case "3:start":
      return store.say("Intrusion détectée. Mes drones effaceront ces éclats dans 90 secondes.", "ORACLE", null, { mood: "hostile", source: "script" });
    case "3:drone": award(200, "Drone"); oracle("drone"); return store.showToast(`Drone d'ORACLE neutralisé${by} : l'éclat est libre.`);
    case "1:round": sfx("success"); award(120, "Canal"); return store.showToast(`Canal validé ! Nouveau signal : canal ${e.round}/3.`);
    case "3:shard": sfx("pickup"); award(150, "Éclat"); return store.showToast(`Éclat de mémoire sauvé${by} : ${e.count} / 4`);
    case "3:extend": return store.showToast(`Chrono-dispositif secoué : +10 s (encore ${e.left})`);
  }
}

function triggerCollapse() {
  const store = useStore.getState();
  useStore.setState({ alert: 1 });
  cinema("collapse");
  // The first line is always scripted; the AI (or the script) continues the monologue.
  store.say(MUSEUM.collapse[0], "ORACLE", null, { mood: "hostile", source: "script" });
  requestGuide("collapse", { roomIndex: 2 }).then((g) => g && useStore.getState().sayItems(guideItems(g), { append: true }));
  setTimeout(() => useStore.getState().alert > 0 && useStore.setState({ alert: 0.15 }), 9000);
}

// Called by the Player when it crosses into a new room
export function onEnterRoom(i) {
  const store = useStore.getState();
  const { game } = store;
  if (store.expedition != null) {
    store.say(EXPEDITIONS[store.expedition].intro, "Votre mission");
    return;
  }
  const firstVisit = !store.visitedRooms.includes(i);
  if (firstVisit) {
    useStore.setState({ visitedRooms: [...store.visitedRooms, i] });
    const room = MUSEUM.rooms[i];
    banner({ kicker: `CHAPITRE ${["I", "II", "III", "IV", "V"][i] || i + 1}  |  ${room.era}`, title: room.name.toUpperCase(), sub: `${room.exhibits.length} souvenirs à raviver`, style: "chapter" }, 3800);
    if (i > 0) setTimeout(() => oracle(`room${i}`, { once: false }), 4200);
  }

  if (i === MUSEUM.rooms.length - 1 && game.ending && !store.epiloguePlayed) {
    useStore.setState({ epiloguePlayed: true });
    // the epilogue leads to Lina's last letter, then the credits, then "Votre 2046"
    const openPanel = () => { if (!unlockLetter("last", { ending: game.ending })) useStore.setState({ endingOpen: true }); };
    store.say(`${ENDINGS[game.ending].title}.`, "Épilogue", null, { mood: defaultMood("ending", game), source: "script" });
    requestGuide("ending", { roomIndex: i }).then((g) => {
      if (!g) return;
      const items = guideItems(g);
      if (!items.length) return openPanel();
      items[items.length - 1].onDone = openPanel;
      useStore.getState().sayItems(items, { append: true });
    });
    return;
  }

  // The room intro (curated content) always plays first; the AI adds flavour on the first visit.
  const speaker = game.phase === "PAST" ? "Guide" : "Votre mémoire";
  store.say(MUSEUM.rooms[i].intro, speaker, null, { mood: defaultMood("room", game, i), source: "script" });
  if (firstVisit) {
    requestGuide("room", { roomIndex: i }).then((g) => {
      if (g && useStore.getState().currentRoom === i) useStore.getState().sayItems(guideItems(g), { append: true });
    });
  }
}

// ── 2046 message wall ─────────────────────────────────────────
// Server first (shared by every team); offline solo keeps messages in localStorage.
const LOCAL_WALL = "a2046:wall";
const localWall = () => { try { return JSON.parse(localStorage.getItem(LOCAL_WALL)) || []; } catch { return []; } };

function addWallMessage(msg) {
  const wall = useStore.getState().wall;
  if (wall.some((m) => m.id === msg.id)) return;
  useStore.setState({ wall: [msg, ...wall].slice(0, 200) });
}

export async function loadWall() {
  try {
    const r = await fetch(`${serverUrl()}/api/wall?limit=60`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error();
    const { messages } = await r.json();
    // keep this device's offline messages visible too
    const local = localWall().filter((m) => !messages.some((x) => x.id === m.id));
    useStore.setState({ wall: [...messages, ...local].sort((a, b) => b.at - a.at) });
  } catch {
    useStore.setState({ wall: localWall() });
  }
}

// → Promise<{ ok, error? }>. Only once the game reached 2046 (the server checks it online).
export function submitWall(text) {
  const store = useStore.getState();
  const check = checkMessage(text);
  if (!check.ok) return Promise.resolve(check);
  if (store.game.phase !== "ENDING") return Promise.resolve({ ok: false, error: "Le mur s'ouvre une fois 2046 atteint." });
  if (store.wallPosted) return Promise.resolve({ ok: false, error: "Vous avez déjà laissé un message pour cette partie." });
  const done = (msg) => { addWallMessage(msg); useStore.setState({ wallPosted: true }); return { ok: true }; };

  if (store.mode === "online" && socket?.connected) {
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve({ ok: false, error: "Le serveur ne répond pas, réessayez." }), 5000);
      socket.emit("wall:submit", { text: check.text }, (res) => {
        clearTimeout(t);
        resolve(res?.ok ? done(res.message) : { ok: false, error: res?.error || "Message refusé." });
      });
    });
  }
  return fetch(`${serverUrl()}/api/wall`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: check.text, name: store.name, ending: store.game.ending }),
    signal: AbortSignal.timeout(4000)
  })
    .then(async (r) => {
      const body = await r.json().catch(() => ({}));
      if (r.ok) return done(body.message);
      if (r.status >= 500) throw new Error();
      return { ok: false, error: body.error || "Message refusé." };
    })
    .catch(() => {
      // no server: the message stays on this device
      const msg = { id: `local-${Date.now()}`, name: cleanName(store.name), text: check.text, ending: store.game.ending, at: Date.now(), local: true };
      localStorage.setItem(LOCAL_WALL, JSON.stringify([msg, ...localWall()].slice(0, 50)));
      return done(msg);
    });
}

// ── AI guide ──────────────────────────────────────────────────
// Always resolves: AI lines from the server, or the scripted fallback. Never blocks the game.
//   online → socket "guide:request" (one AI call per moment, shared by the whole room)
//   solo   → POST /api/guide if a server is reachable, else the local script
// Resolves to null if the game restarted meanwhile (stale answer).
const GUIDE_WAIT_MS = 5500;   // server timeout (4 s) + network margin
let guideEpoch = 0;
let soloServer = null;        // null = unknown, false = unreachable (stop trying)

export function requestGuide(trigger, params = {}) {
  const store = useStore.getState();
  const epoch = guideEpoch;
  const fallback = () => scriptedGuide(trigger, useStore.getState().game, params);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (g) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(g && Array.isArray(g.lines) ? g : fallback());
    };
    const timer = setTimeout(() => finish(null), GUIDE_WAIT_MS);

    if (store.mode === "online") {
      if (!socket?.connected) return finish(null);
      socket.emit("guide:request", { trigger, ...params }, finish);
    } else if (soloServer === false) {
      finish(null);
    } else {
      fetch(`${serverUrl()}/api/guide`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ trigger, ...params, game: store.game, playerNames: [store.name] })
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((g) => { soloServer = true; finish(g); })
        .catch(() => { soloServer = false; finish(null); });
    }
  }).then((g) => (epoch === guideEpoch ? g : null));
}

const guideItems = (g) => g.lines.map((text) => ({ text, speaker: g.speaker, source: g.source, mood: g.mood }));

// ── Intelligent NPCs ──────────────────────────────────────────
// Resolves { ok, text } and never rejects: the chat falls back to scripted lines.
export async function askNpc(npcId, question, history) {
  try {
    const r = await fetch(`${serverUrl()}/api/npc`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ npcId, question, history: history.map(({ role, content }) => ({ role, content })) }),
      signal: AbortSignal.timeout(26000)
    });
    const body = await r.json().catch(() => ({}));
    return r.ok && body.text ? { ok: true, text: body.text } : { ok: false };
  } catch { return { ok: false }; }
}
