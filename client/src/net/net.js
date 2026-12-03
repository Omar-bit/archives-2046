// Network layer. The rest of the app only calls: startSolo, startOnline, dispatch, sendMove, leave.
// Solo mode runs the SAME shared reducer locally, so every feature works offline.
import { io } from "socket.io-client";
import { applyAction, createGameState } from "@shared/game.js";
import { MUSEUM, BEATS, ENDINGS } from "@shared/museum.js";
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
const FRESH_UI = { alert: 0, endingOpen: false, epiloguePlayed: false, beatEndsAt: null, plaque: null };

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
    case "beat:open": {
      document.exitPointerLock?.();
      useStore.setState({ beatEndsAt: event.durationMs ? Date.now() + event.durationMs : null, plaque: null });
      const beat = BEATS[event.beatId];
      store.say(beat.context, beat.speaker);
      break;
    }
    case "beat:resolved": {
      const beat = BEATS[event.beatId];
      const opt = beat.options.find((o) => o.id === event.optionId);
      useStore.setState({ beatEndsAt: null });
      store.showToast(`Choix retenu : ${opt.label}${event.timedOut ? " (temps écoulé)" : ""}`);
      if (game.phase === "COLLAPSE" && event.roomIndex === 2) break; // the collapse event speaks
      const door = game.ending ? "La porte de 2046 s'ouvre." : "La porte suivante s'ouvre. Continuez.";
      store.say([...beat.fallback[event.optionId], door], beat.speaker);
      break;
    }
    case "collapse": return triggerCollapse();
    case "ending:reveal":
      useStore.setState({ alert: 0 });
      if (store.currentRoom === MUSEUM.rooms.length - 1) setTimeout(() => onEnterRoom(store.currentRoom), 6000);
      break;
    case "game:restart":
      input.respawn = true;
      useStore.setState({ ...FRESH_UI, currentRoom: 0 });
      store.showToast("Une nouvelle visite commence.");
      break;
  }
}

function triggerCollapse() {
  const store = useStore.getState();
  const last = store.game.choices.at(-1);
  const reaction = last ? BEATS[last.beatId].fallback[last.optionId] : [];
  useStore.setState({ alert: 1 });
  store.say([...MUSEUM.collapse, ...reaction], "ORACLE");
  setTimeout(() => useStore.getState().alert > 0 && useStore.setState({ alert: 0.15 }), 9000);
}

// Called by the Player when it crosses into a new room
export function onEnterRoom(i) {
  const store = useStore.getState();
  const { game } = store;
  if (i === MUSEUM.rooms.length - 1 && game.ending && !store.epiloguePlayed) {
    useStore.setState({ epiloguePlayed: true });
    store.say(ENDINGS[game.ending].epilogue, "Épilogue", () => useStore.setState({ endingOpen: true }));
    return;
  }
  const speaker = game.phase === "PAST" ? "Guide" : "Votre mémoire";
  store.say(MUSEUM.rooms[i].intro, speaker);
}
