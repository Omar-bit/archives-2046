// Puzzle 1 — Timeline (room 0). The room's five exhibits are dealt across players as "cards".
// Revive them with the chrono-beam in chronological order. A wrong one flashes red and stays
// faded. Co-op: you can only revive the cards you hold, so players must talk ("who has 2007?").
import { MUSEUM } from "../museum.js";

const ROOM = 0;
const exhibits = () => MUSEUM.rooms[ROOM].exhibits;
const yearOf = (id) => exhibits().find((e) => e.id === id)?.year;

export const timeline = {
  type: "timeline",

  init(playerIds, rng = Math.random) {
    const ids = exhibits().map((e) => e.id);
    const data = { placed: [], hands: {}, lastWrong: null };
    deal(data, ids, playerIds, rng);
    return data;
  },

  // Re-deal the unplaced cards when players join or leave (nobody holds a card of a ghost)
  refresh(data, playerIds, rng = Math.random) {
    const unplaced = exhibits().map((e) => e.id).filter((id) => !data.placed.includes(id));
    const holders = Object.keys(data.hands);
    const same = holders.length === playerIds.length && holders.every((p) => playerIds.includes(p));
    if (same) return false;
    data.hands = {};
    deal(data, unplaced, playerIds, rng);
    return true;
  },

  apply(data, action, playerId, ctx) {
    if (action.action !== "place") return { ok: false, error: "Action inconnue." };
    const id = action.payload?.exhibitId;
    if (!yearOf(id)) return { ok: false, error: "Carte inconnue." };
    if (data.placed.includes(id)) return { ok: false, error: "Déjà ravivé." };
    const solo = (ctx.playerIds?.length ?? 1) <= 1;
    if (!solo && !data.hands[playerId]?.includes(id)) {
      const holder = Object.keys(data.hands).find((p) => data.hands[p].includes(id));
      return { ok: false, error: "Ce souvenir est tenu par un autre joueur.", holder };
    }
    const next = Math.min(...exhibits().filter((e) => !data.placed.includes(e.id)).map((e) => e.year));
    if (yearOf(id) !== next) {
      data.lastWrong = { exhibitId: id, t: ctx.now };
      return { ok: true, events: [{ type: "puzzle:update", roomIndex: ROOM, result: "wrong", exhibitId: id, by: playerId }] };
    }
    data.placed.push(id);
    for (const p of Object.keys(data.hands)) data.hands[p] = data.hands[p].filter((x) => x !== id);
    return { ok: true, revive: id, solved: data.placed.length === exhibits().length };
  }
};

function deal(data, ids, playerIds, rng) {
  const players = playerIds.length ? playerIds : ["solo"];
  const shuffled = [...ids].sort(() => rng() - 0.5);
  for (const p of players) data.hands[p] = [];
  shuffled.forEach((id, i) => data.hands[players[i % players.length]].push(id));
}
