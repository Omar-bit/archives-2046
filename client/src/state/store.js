import { create } from "zustand";
import { createGameState } from "@shared/game.js";

let captionTimer = null;

export const useStore = create((set, get) => ({
  // navigation
  screen: "lobby",            // lobby | game | visit
  mode: "solo",               // solo | online
  name: "",
  roomCode: null,
  myId: "solo",
  connected: false,

  // authoritative (online) or local (solo) game state
  game: createGameState(),
  players: {},                // id -> { name, color }

  // local UI state
  currentRoom: 0,
  nearTarget: null,           // { type: 'exhibit'|'core', roomIndex, exhibit? }
  plaque: null,               // exhibit object when the plaque is open
  caption: null,              // { speaker, text }
  toast: null,
  alert: 0,                   // 0..1 collapse red-alert intensity
  showHelp: false,
  beatEndsAt: null,           // local timestamp when the online vote closes
  endingOpen: false,          // "Votre 2046" panel
  epiloguePlayed: false,
  settings: { reducedMotion: false },

  set: (partial) => set(partial),
  setGame: (game) => set({ game }),

  // Sequential subtitles (accessibility: every spoken/AI line is captioned)
  say(lines, speaker = "Guide", onDone = null) {
    clearTimeout(captionTimer);
    const queue = Array.isArray(lines) ? [...lines] : [lines];
    const next = () => {
      const text = queue.shift();
      if (!text) { set({ caption: null }); onDone?.(); return; }
      set({ caption: { speaker, text } });
      captionTimer = setTimeout(next, 1800 + text.length * 45);
    };
    next();
  },

  showToast(text) {
    set({ toast: text });
    setTimeout(() => get().toast === text && set({ toast: null }), 2600);
  }
}));
