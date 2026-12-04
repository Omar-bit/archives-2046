import { create } from "zustand";
import { createGameState } from "@shared/game.js";
import { speak } from "../world/lipsync.js";

let captionTimer = null;
let captionQueue = [];

function playNext() {
  clearTimeout(captionTimer);
  const item = captionQueue.shift();
  if (!item) { useStore.setState({ caption: null }); return; }
  useStore.setState((s) => ({ caption: item, guideMood: item.mood || s.guideMood }));
  const { settings } = useStore.getState();
  // Lips follow every captioned line; read-aloud (young readers, low vision, older players) uses
  // the most natural voice available, captions stay on screen.
  const speaker = item.speaker || "Guide";
  speak(speaker, item.text, { voice: !!settings.voice, rate: settings.playStyle === "calm" ? 0.9 : 1,
    female: /Sana|Aïcha|Nora|Inès|Leïla|Lina|Zohra/.test(speaker), pitch: speaker === "ORACLE" ? 0.62 : undefined });
  // slower reading pace in the calm style and with large text
  const pace = settings.playStyle === "calm" || settings.bigText ? 70 : 45;
  captionTimer = setTimeout(() => { item.onDone?.(); playNext(); }, 2200 + item.text.length * pace);
}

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
  escale: false,              // Tunisian seaside stopover (client-only level)
  tnObjective: null, tnFact: null,
  showTravel: false, showHowTo: false, howToAuto: true, photo: false,          // "Voyager" menu: jump to any world
  expedition: null,           // index of the era being lived (outside the museum), or null
  encounter: null,
  cinematic: null,            // { id, cards, dur, start, flash } while a cinematic plays
  aimTarget: null,            // { id, label } what the chrono-beam would hit
  puzzlePanel: null,          // roomIndex whose accessible puzzle panel is open
  wrongFlash: null,           // { id, at } exhibit that was revived out of order (red flash)
  nearTarget: null,           // { type: 'exhibit'|'core', roomIndex, exhibit? }
  plaque: null,               // exhibit object when the plaque is open
  caption: null,              // { speaker, text, source?, mood? }
  guideMood: "warm",          // warm | uneasy | cold | hostile — drives the orb and caption border
  run: { score: 0, combo: 0, comboUntil: 0 }, // this visit's points and combo chain
  career: (() => { try { const c = JSON.parse(localStorage.getItem("a2046:career:v1")); if (c && typeof c.xp === "number") return { xp: c.xp, best: c.best || 0, echoes: c.echoes || [], said: c.said || [], culture: c.culture || [] }; } catch { /* none */ } return { xp: 0, best: 0, echoes: [], said: [], culture: [] }; })(),
  discovery: null,
  reel: null,                 // { title, shots } archive footage playing full screen            // { era, id } open discovery card
  showJournal: false,         // era journal (J)
  popups: [],                 // floating "+120 x3" score popups
  banner: null,               // { kicker, title, sub, style } big centred announcement
  visitedRooms: [],           // rooms already entered (AI flavour once per room)
  toast: null,
  alert: 0,                   // 0..1 collapse red-alert intensity
  showHelp: false,
  wall: [],                   // 2046 message wall, newest first: { id, name, text, ending, at, local? }
  wallPosted: false,          // this player already left a message in this game
  showDevice: false,          // phone pairing panel (QR code)
  phonePaired: 0,             // chrono-devices linked to my seat
  beatEndsAt: null,           // local timestamp when the online vote closes
  interior: null,             // { key } while inside an enterable house (world/Interiors.jsx)
  hp: 100, hurtAt: 0,         // chrono-shield (third-person combat against ORACLE drones)
  npcChat: null,              // { id, name, role, year, hello, fallback, color } free AI conversation
  letter: null, credits: false, // an open letter from Lina / the closing credits
  endingOpen: false,          // "Votre 2046" panel
  epiloguePlayed: false,
  settings: { view: "first", reducedMotion: false, sound: true, playStyle: "adventure", bigText: false, voice: false, quality: typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches ? "low" : "high" },

  set: (partial) => set(partial),
  setGame: (game) => set({ game }),

  // Sequential subtitles (accessibility: every spoken/AI line is captioned).
  // Items: { text, speaker, source?: "ai"|"script", mood?, onDone? }.
  // append: queue after what is playing instead of interrupting it.
  sayItems(items, { append = false } = {}) {
    items = items.filter((it) => it?.text);
    if (!items.length) return;
    if (append && get().caption) { captionQueue.push(...items); return; }
    captionQueue = [...items];
    playNext();
  },

  say(lines, speaker = "Guide", onDone = null, { append = false, ...extra } = {}) {
    const items = (Array.isArray(lines) ? lines : [lines]).filter(Boolean).map((text) => ({ text, speaker, ...extra }));
    if (!items.length) return onDone?.();
    items[items.length - 1].onDone = onDone;
    get().sayItems(items, { append });
  },

  showToast(text) {
    set({ toast: text });
    setTimeout(() => get().toast === text && set({ toast: null }), 2600);
  }
}));
