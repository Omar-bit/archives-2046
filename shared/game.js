// ─────────────────────────────────────────────────────────────
// SHARED GAME LOGIC — runs on the server (authoritative, online)
// and in the browser (solo mode). Same code = same rules.
// ─────────────────────────────────────────────────────────────
import { MUSEUM, BEATS, ENDINGS, beatForRoom } from "./museum.js";
import { PUZZLE_BY_ROOM } from "./puzzles/index.js";
import { freshExpeditions, applyExpedition, expeditionAt } from "./expeditions.js";

// World layout (metres). Rooms are laid out one after another along -Z.
export const LAYOUT = {
  roomW: 24,      // width (x)
  roomD: 28,      // depth (z)
  roomH: 7,       // height
  wallT: 0.4,     // wall thickness
  doorW: 3.2,     // doorway width
  doorH: 3.6,
  playerR: 0.35,  // collision radius
  eyeH: 1.6
};

export const ROOM_COUNT = MUSEUM.rooms.length;
export const COLLAPSE_AFTER_ROOM = 2; // restoring room index 2 (2026–2033) triggers 2033

export const roomCenterZ = (i) => -i * LAYOUT.roomD - LAYOUT.roomD / 2;
export const roomStartZ = (i) => -i * LAYOUT.roomD;          // entrance wall
export const roomIndexAtZ = (z) =>
  Math.max(0, Math.min(ROOM_COUNT - 1, Math.floor(-z / LAYOUT.roomD)));

// Exhibit slots: alternate left/right along each room.
export function exhibitPosition(roomIndex, k) {
  const side = k % 2 === 0 ? -1 : 1;
  const row = Math.floor(k / 2);           // 0..2
  const x = side * (LAYOUT.roomW / 2 - 2.6);
  const z = roomCenterZ(roomIndex) + (row - 1) * 8;
  return [x, 0, z];
}

// Where an exhibit's live scene plays: in front of the pedestal, toward the aisle.
export function scenePosition(roomIndex, k) {
  const [x, , z] = exhibitPosition(roomIndex, k);
  return [x - Math.sign(x) * 3.4, 0, z];
}

// Puzzle spots, relative to the room centre [x, z] (negative z = toward the far wall)
export const PUZZLE_SPOTS = {
  terminal: [-3.5, -12],        // room 1: LIGO terminal (shows the sequence), faces the entrance
  keypad: [3.5, 12],            // room 1: keypad, at the opposite end, faces the far wall
  plates: [[-4, 11], [4, -11], [0, 6]],
  shards: [[-3.5, 11], [3.5, 11], [-4, 2], [4, -2], [-3.5, -11], [3.5, -11]]
};
export const PLATE_R = 1.3, SHARD_R = 1.2;
export const spotWorld = (roomIndex, [x, z]) => [x, roomCenterZ(roomIndex) + z];

// Exploration progress is shared by the authority and HUD.
export function memoryProgress(state, roomIndex) {
  const exhibits = MUSEUM.rooms[roomIndex]?.exhibits || [];
  return { found: exhibits.filter((e) => state.revived[e.id]).length,
    needed: roomIndex === 0 ? exhibits.length : Math.min(3, exhibits.length) };
}

export const BEAT_VOTE_MS = 20_000; // online vote window

export function createGameState(playerIds = [], rng = Math.random) {
  return {
    phase: "PAST",                 // PAST → COLLAPSE → RESCUE → ENDING
    expeditions: freshExpeditions(),
    // puzzle: { type, status: "locked"|"active"|"solved", data } — the hall has none
    rooms: MUSEUM.rooms.map((_, i) => ({
      restored: false,
      puzzle: PUZZLE_BY_ROOM[i]
        ? { type: PUZZLE_BY_ROOM[i].type, status: i === 0 ? "active" : "locked", data: i === 0 && playerIds.length ? PUZZLE_BY_ROOM[i].init(playerIds, rng) : null }
        : null
    })),
    doors: Array(ROOM_COUNT - 1).fill(false), // door i = between room i and i+1
    revived: {},                   // exhibitId -> true once hit by the chrono-beam
    choices: [],                   // [{ beatId, optionId, by, t }]
    scores: { trust: 0, chaos: 0, rescued: 0 },
    pendingBeat: null,             // { beatId, votes:{[pid]:optionId}, order:[pid], deadline }
    ending: null                   // null | "ALLIANCE" | "DOMINATION" | "FRAGILE"
  };
}

// Deterministic endings (PRD §3)
export function computeEnding({ trust, chaos }) {
  if (chaos >= 3) return "DOMINATION";
  if (trust >= 2 && chaos <= 1) return "ALLIANCE";
  return "FRAGILE";
}

const fail = (error) => ({ ok: false, error, events: [] });

// Reducer: validates an action and mutates state. Returns { ok, events:[], error? }.
// ctx = { playerCount, now } — supplied by the authority (server or solo client).
export function applyAction(state, action, playerId = "solo", ctx = {}) {
  const now = ctx.now ?? Date.now();
  const playerIds = ctx.playerIds ?? [playerId];
  const playerCount = Math.max(1, ctx.playerCount ?? playerIds.length);
  ctx = { ...ctx, now, playerIds, playerCount, rng: ctx.rng || Math.random, trusted: !!ctx.trusted };
  refreshPuzzles(state, ctx);

  switch (action?.type) {
    case "expedition:interact":
      return applyExpedition(state, action, playerId, ctx, reachableRoom(state));
    case "core:restore": {
      const i = action.roomIndex;
      const next = state.rooms.findIndex((r) => !r.restored);
      if (!Number.isInteger(i) || i !== next || i >= ROOM_COUNT - 1) return fail("Cette salle n'est pas encore accessible.");
      if (state.pendingBeat) return fail("Un choix est en attente.");
      if (!state.expeditions[i].completed) return fail("Traversez le portail de cette époque et aidez ses habitants avant de restaurer le noyau.");
      const pz = state.rooms[i].puzzle;
      if (pz && pz.status !== "solved") return fail("Le noyau est verrouillé : résolvez d'abord l'énigme de la salle.");
      const memories = memoryProgress(state, i);
      if (memories.found < memories.needed) return fail(`Ravivez les souvenirs de cette époque : ${memories.found}/${memories.needed}.`);
      state.rooms[i].restored = true;
      if (state.phase === "COLLAPSE") state.phase = "RESCUE";

      const events = [{ type: "room:restored", roomIndex: i, by: playerId }];
      const beatId = beatForRoom(i);
      if (beatId) {
        const deadline = playerCount > 1 ? now + BEAT_VOTE_MS : null;
        state.pendingBeat = { beatId, votes: {}, order: [], deadline };
        events.push({ type: "beat:open", beatId, roomIndex: i, deadline, durationMs: deadline ? BEAT_VOTE_MS : null });
      } else {
        finishRoom(state, i, events, ctx);
      }
      return { ok: true, events };
    }

    case "beat:vote": {
      const pb = state.pendingBeat;
      if (!pb || pb.beatId !== action.beatId) return fail("Aucun choix en cours.");
      const beat = BEATS[pb.beatId];
      if (!beat.options.some((o) => o.id === action.optionId)) return fail("Option inconnue.");
      if (!(playerId in pb.votes)) pb.order.push(playerId);
      pb.votes[playerId] = action.optionId;

      const tally = tallyVotes(pb);
      const voters = Object.keys(pb.votes).length;
      const majority = Object.entries(tally).find(([, n]) => n > playerCount / 2);
      if (majority) return { ok: true, events: resolveBeat(state, majority[0], ctx) };
      if (voters >= playerCount) return { ok: true, events: resolveBeat(state, pluralityWinner(pb), ctx) };
      return { ok: true, events: [] }; // live counts travel via game:state
    }

    case "memory:revive": {
      const found = findExhibit(action.exhibitId);
      if (!found) return fail("Souvenir inconnu.");
      if (found.roomIndex > reachableRoom(state)) return fail("Cette salle n'est pas encore accessible.");
      if (state.revived[action.exhibitId]) return { ok: true, events: [] };
      // Room 0: reviving IS the timeline puzzle (chronological order, cards per player)
      const tl = state.rooms[0].puzzle;
      if (found.roomIndex === 0 && tl.status === "active") {
        return applyPuzzle(state, 0, { action: "place", payload: { exhibitId: action.exhibitId } }, playerId, ctx);
      }
      state.revived[action.exhibitId] = true;
      return { ok: true, events: [{ type: "memory:revived", exhibitId: action.exhibitId, roomIndex: found.roomIndex, by: playerId }] };
    }

    case "puzzle:action": {
      const i = action.roomIndex;
      if (!Number.isInteger(i) || !state.rooms[i]?.puzzle) return fail("Énigme inconnue.");
      if (typeof action.action !== "string") return fail("Action inconnue.");
      return applyPuzzle(state, i, { action: action.action, payload: action.payload }, playerId, ctx);
    }

    case "device:sensor": {
      // Phone chrono-device: a shake recharges the rescue countdown
      if (action.kind !== "shake") return fail("Capteur inconnu.");
      const r = state.rooms[3].puzzle;
      if (r.status !== "active") return { ok: true, events: [] };
      return applyPuzzle(state, 3, { action: "extend" }, playerId, { ...ctx, trusted: true });
    }

    case "game:restart": {
      if (state.phase !== "ENDING") return fail("La partie n'est pas terminée.");
      Object.assign(state, createGameState(playerIds, ctx.rng));
      return { ok: true, events: [{ type: "game:restart", by: playerId }] };
    }

    default:
      return fail(`Action inconnue: ${action?.type}`);
  }
}

// Last room the players can walk into (doors open up to it)
export function reachableRoom(state) {
  const i = state.doors.findIndex((d) => !d);
  return i < 0 ? ROOM_COUNT - 1 : i;
}

export function findExhibit(id) {
  for (let r = 0; r < MUSEUM.rooms.length; r++) {
    const k = MUSEUM.rooms[r].exhibits.findIndex((e) => e.id === id);
    if (k >= 0) return { roomIndex: r, k, exhibit: MUSEUM.rooms[r].exhibits[k] };
  }
  return null;
}

// Called by the authority when the vote timer runs out (never by clients).
export function expireBeat(state, beatId, ctx = {}) {
  const pb = state.pendingBeat;
  if (!pb || pb.beatId !== beatId) return { ok: false, events: [] };
  ctx = { now: Date.now(), playerIds: [], rng: Math.random, ...ctx };
  const optionId = pb.order.length ? pluralityWinner(pb) : BEATS[beatId].options[0].id;
  return { ok: true, events: resolveBeat(state, optionId, ctx, true) };
}

// ── Puzzles ───────────────────────────────────────────────────
// Initialise active puzzles and adapt them to who is in the game (joins/leaves).
export function refreshPuzzles(state, ctx) {
  let changed = false;
  state.rooms.forEach((room, i) => {
    const pz = room.puzzle, mod = PUZZLE_BY_ROOM[i];
    if (!pz || pz.status !== "active" || !ctx.playerIds?.length) return;
    if (!pz.data) { pz.data = mod.init(ctx.playerIds, ctx.rng || Math.random); changed = true; }
    else if (mod.refresh?.(pz.data, ctx.playerIds, ctx.rng || Math.random)) changed = true;
  });
  return changed;
}

function applyPuzzle(state, i, action, playerId, ctx) {
  const pz = state.rooms[i].puzzle, mod = PUZZLE_BY_ROOM[i];
  if (pz.status === "locked" || !pz.data) return fail("Cette énigme n'est pas encore active.");
  if (pz.status === "solved" && mod.type !== "rescue") return fail("Énigme déjà résolue.");
  const res = mod.apply(pz.data, action, playerId, ctx, pz);
  if (!res.ok) return fail(res.error);
  const events = [...(res.events || [])];
  if (res.revive) {
    state.revived[res.revive] = true;
    events.push({ type: "memory:revived", exhibitId: res.revive, roomIndex: i, by: playerId });
  }
  if (res.rescued != null) state.scores.rescued = res.rescued;
  if (res.chaos) state.scores.chaos += res.chaos;
  if (res.solved && pz.status !== "solved") {
    pz.status = "solved";
    events.push({ type: "puzzle:solved", roomIndex: i, by: playerId });
  }
  return { ok: true, events, quiet: !!res.quiet };
}

// What a player standing at (x, z) triggers: plates, the rescue start, shard pickups.
// Used by the server (from player:move) and by the solo client (local authority).
export function positionActions(state, roomIndex, x, z, now = Date.now()) {
  const out = [];
  if (expeditionAt(x, z) >= 0) return out;
  const pz = state.rooms[roomIndex]?.puzzle;
  if (!pz?.data || pz.status === "locked") return out;
  const near = (spot, r) => { const [sx, sz] = spotWorld(roomIndex, spot); return Math.hypot(x - sx, z - sz) < r; };
  if (pz.type === "plates" && pz.status === "active") {
    pz.data.activeUntil.forEach((until, i) => {
      // refresh at most every 0.4 s while standing on it
      if (near(PUZZLE_SPOTS.plates[i], PLATE_R) && until - now < pz.data.windowMs - 400) {
        out.push({ type: "puzzle:action", roomIndex, action: "step", payload: { plate: i } });
      }
    });
  }
  if (pz.type === "rescue") {
    if (pz.status === "active" && !pz.data.deadline) out.push({ type: "puzzle:action", roomIndex, action: "start" });
    pz.data.collected.forEach((got, i) => {
      if (!got && !pz.data.drones[i] && near(PUZZLE_SPOTS.shards[i], SHARD_R)) {
        out.push({ type: "puzzle:action", roomIndex, action: "collect", payload: { shard: i } });
      }
    });
  }
  return out;
}

// The game as one player may see it (hides the decoder sequence from non-listeners online).
export function viewGame(state, playerId, playerCount) {
  const pz = state.rooms[1]?.puzzle;
  if (!pz?.data || pz.status === "solved" || playerCount <= 1) return state;
  const data = PUZZLE_BY_ROOM[1].view(pz.data, playerId, playerCount);
  if (data === pz.data) return state;
  const rooms = state.rooms.slice();
  rooms[1] = { ...rooms[1], puzzle: { ...pz, data } };
  return { ...state, rooms };
}

function tallyVotes(pb) {
  const t = {};
  for (const o of Object.values(pb.votes)) t[o] = (t[o] || 0) + 1;
  return t;
}

// Most votes wins; ties go to the option that was voted first.
function pluralityWinner(pb) {
  const tally = tallyVotes(pb);
  const best = Math.max(...Object.values(tally));
  for (const pid of pb.order) if (tally[pb.votes[pid]] === best) return pb.votes[pid];
}

function resolveBeat(state, optionId, ctx, timedOut = false) {
  const now = ctx.now;
  const pb = state.pendingBeat;
  const beat = BEATS[pb.beatId];
  const opt = beat.options.find((o) => o.id === optionId);
  state.scores.trust += opt.trust;
  state.scores.chaos += opt.chaos;
  const by = pb.order.find((pid) => pb.votes[pid] === optionId) ?? "timeout";
  state.choices.push({ beatId: pb.beatId, optionId, by, t: now });
  const tally = tallyVotes(pb);
  state.pendingBeat = null;

  const events = [{ type: "beat:resolved", beatId: pb.beatId, optionId, roomIndex: beat.roomIndex, tally, timedOut }];
  finishRoom(state, beat.roomIndex, events, ctx);
  return events;
}

// After a room's core (and beat) are done: open its door, advance the story.
function finishRoom(state, i, events, ctx) {
  if (i < state.doors.length) state.doors[i] = true;
  // the next room's puzzle wakes up
  const next = state.rooms[i + 1]?.puzzle;
  if (next && next.status === "locked") {
    next.status = "active";
    next.data = ctx.playerIds?.length ? PUZZLE_BY_ROOM[i + 1].init(ctx.playerIds, ctx.rng || Math.random) : null;
  }
  if (i === COLLAPSE_AFTER_ROOM && state.phase === "PAST") {
    state.phase = "COLLAPSE";
    events.push({ type: "collapse" });
  }
  if (state.rooms.every((r, idx) => r.restored || idx === ROOM_COUNT - 1)) {
    state.phase = "ENDING";
    state.ending = computeEnding(state.scores);
    events.push({ type: "ending:reveal", ending: state.ending, scores: { ...state.scores } });
  }
}

export { BEATS, ENDINGS };
