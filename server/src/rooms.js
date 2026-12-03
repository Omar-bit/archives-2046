import { randomUUID } from "node:crypto";
import { createGameState } from "../../shared/game.js";

const rooms = new Map();
const COLORS = ["#38bdf8", "#f472b6", "#a3e635", "#fbbf24", "#a78bfa", "#fb923c", "#2dd4bf", "#f87171"];
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I confusion

function newCode() {
  let c;
  do c = Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");
  while (rooms.has(c));
  return c;
}

export function createRoom() {
  const code = newCode();
  let last = "";
  const room = {
    code, game: createGameState(), players: {}, moves: {}, emptySince: null, guideCache: new Map(), devices: new Map(), wallPosted: new Set(),
    dirty() { const s = JSON.stringify(this.moves); const d = s !== last; last = s; return d; }
  };
  rooms.set(code, room);
  return room;
}

export const getRoom = (code) => rooms.get(code);

export function addPlayer(room, { name, wanted, socketId }) {
  const existing = wanted && room.players[wanted];
  const id = existing ? wanted : randomUUID();
  const used = new Set(Object.values(room.players).map((p) => p.color));
  room.players[id] = {
    name: String(name || "Nuitudiant").slice(0, 16),
    color: existing?.color || COLORS.find((c) => !used.has(c)) || COLORS[0],
    socketId
  };
  room.emptySince = null;
  return id;
}

export function removePlayer(room, id, socketId) {
  if (room.players[id]?.socketId !== socketId) return; // a newer connection took this seat
  delete room.players[id];
  delete room.moves[id];
  if (!Object.keys(room.players).length) room.emptySince = Date.now();
}

export const publicPlayers = (room) =>
  Object.fromEntries(Object.entries(room.players).map(([id, p]) => [id, { name: p.name, color: p.color }]));

export function sweepEmptyRooms() {
  for (const [code, r] of rooms) {
    if (r.emptySince && Date.now() - r.emptySince > 10 * 60_000) { clearTimeout(r.beatTimer?.id); clearTimeout(r.rescueTimer?.id); rooms.delete(code); }
  }
}
