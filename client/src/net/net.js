// Network layer. The rest of the app only calls: startSolo, startOnline, dispatch, sendMove, leave.
// Solo mode runs the SAME shared reducer locally, so every feature works offline.
import { io } from "socket.io-client";
import { applyAction, createGameState } from "@shared/game.js";
import { MUSEUM, BEATS, ENDINGS } from "@shared/museum.js";
import { scriptedGuide, defaultMood } from "@shared/guide.js";
import { useStore } from "../state/store.js";
import { input, remoteTransforms } from "../state/input.js";

let socket = null;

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
    name, game: createGameState(), players: { solo: { name, color: "#38bdf8" } },
    screen: "game", currentRoom: 0, ...FRESH_UI
  });
  onEnterRoom(0);
}

// Local UI flags reset at every (re)start
const FRESH_UI = { alert: 0, endingOpen: false, epiloguePlayed: false, beatEndsAt: null, plaque: null, visitedRooms: [], guideMood: "warm" };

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
          name, game: res.state.game, players: res.state.players, screen: "game", currentRoom: 0, ...FRESH_UI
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
    socket.on("game:state", (game) => useStore.setState({ game }));
    socket.on("game:event", (event) => handleEvent(event));
    socket.on("disconnect", () => useStore.setState({ connected: false }));
  });
}

export function leave() {
  guideEpoch++;
  if (socket) { socket.removeAllListeners(); socket.disconnect(); socket = null; }
  remoteTransforms.clear();
}

// Every gameplay action goes through here. Clients ASK, the authority DECIDES.
export function dispatch(action) {
  const store = useStore.getState();
  if (store.mode === "online" && socket) {
    socket.emit("game:action", action, (res) => {
      if (!res?.ok && res?.error) store.showToast(res.error);
    });
    return;
  }
  const game = structuredClone(store.game);
  const res = applyAction(game, action, "solo", { playerCount: 1, now: Date.now() });
  if (!res.ok) return store.showToast(res.error);
  useStore.setState({ game });
  for (const e of res.events) handleEvent(e);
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
