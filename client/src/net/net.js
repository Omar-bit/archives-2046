// Network layer. The rest of the app only calls: startSolo, startOnline, dispatch, sendMove, leave.
// Solo mode runs the SAME shared reducer locally, so every feature works offline.
import { io } from "socket.io-client";
import { applyAction, createGameState, positionActions } from "@shared/game.js";
import { MUSEUM, BEATS, ENDINGS } from "@shared/museum.js";
import { scriptedGuide, defaultMood } from "@shared/guide.js";
import { useStore } from "../state/store.js";
import { input, remoteTransforms } from "../state/input.js";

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

export function startSolo(name) {
  leave();
  useStore.setState({
    mode: "solo", myId: "solo", roomCode: null, connected: false,
    name, game: createGameState(["solo"]), players: { solo: { name, color: "#38bdf8" } },
    screen: "game", currentRoom: 0, ...FRESH_UI
  });
  onEnterRoom(0);
}

// Local UI flags reset at every (re)start
const FRESH_UI = { phonePaired: 0, showDevice: false, puzzlePanel: null, wrongFlash: null, alert: 0, endingOpen: false, epiloguePlayed: false, beatEndsAt: null, plaque: null, visitedRooms: [], guideMood: "warm" };

export function startOnline(name, code = null) {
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
        onEnterRoom(0);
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
  const res = applyAction(game, action, "solo", { playerIds: ["solo"], now: Date.now(), trusted });
  if (!res.ok) return trusted || store.showToast(res.error);
  if (res.quiet && !res.events.length) return;
  useStore.setState({ game });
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
    case "room:restored": {
      const who = store.players[event.by]?.name;
      store.showToast(`Mémoire restaurée : ${MUSEUM.rooms[event.roomIndex].name}${who && event.by !== store.myId ? ` (par ${who})` : ""}`);
      if (game.phase === "RESCUE") useStore.setState({ alert: 0 });
      break;
    }
    case "memory:revived": {
      const ex = MUSEUM.rooms[event.roomIndex].exhibits.find((e) => e.id === event.exhibitId);
      const who = store.players[event.by]?.name;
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
      if (store.currentRoom === MUSEUM.rooms.length - 1) setTimeout(() => onEnterRoom(store.currentRoom), 6000);
      break;
    case "game:restart":
      guideEpoch++;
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
      useStore.setState({ wrongFlash: { id: e.exhibitId, at: performance.now() } });
      return store.showToast(`Pas encore${by} : un souvenir plus ancien doit être ravivé d'abord.`);
    case "1:wrong": return store.showToast(`Séquence incorrecte${by} : le décodeur se réinitialise.`);
    case "2:plate": return store.showToast(`Plaque ${e.plate + 1} activée${by}.`);
    case "3:start":
      return store.say("Intrusion détectée. Mes drones effaceront ces éclats dans 90 secondes.", "ORACLE", null, { mood: "hostile", source: "script" });
    case "3:drone": return store.showToast(`Drone d'ORACLE neutralisé${by} : l'éclat est libre.`);
    case "3:shard": return store.showToast(`Éclat de mémoire sauvé${by} : ${e.count} / 4`);
    case "3:extend": return store.showToast(`Chrono-dispositif secoué : +10 s (encore ${e.left})`);
  }
}

function triggerCollapse() {
  const store = useStore.getState();
  useStore.setState({ alert: 1 });
  // The first line is always scripted; the AI (or the script) continues the monologue.
  store.say(MUSEUM.collapse[0], "ORACLE", null, { mood: "hostile", source: "script" });
  requestGuide("collapse", { roomIndex: 2 }).then((g) => g && useStore.getState().sayItems(guideItems(g), { append: true }));
  setTimeout(() => useStore.getState().alert > 0 && useStore.setState({ alert: 0.15 }), 9000);
}

// Called by the Player when it crosses into a new room
export function onEnterRoom(i) {
  const store = useStore.getState();
  const { game } = store;
  const firstVisit = !store.visitedRooms.includes(i);
  if (firstVisit) useStore.setState({ visitedRooms: [...store.visitedRooms, i] });

  if (i === MUSEUM.rooms.length - 1 && game.ending && !store.epiloguePlayed) {
    useStore.setState({ epiloguePlayed: true });
    const openPanel = () => useStore.setState({ endingOpen: true });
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
