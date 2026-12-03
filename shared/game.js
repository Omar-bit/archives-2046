// ─────────────────────────────────────────────────────────────
// SHARED GAME LOGIC — runs on the server (authoritative, online)
// and in the browser (solo mode). Same code = same rules.
// ─────────────────────────────────────────────────────────────
import { MUSEUM, BEATS, ENDINGS, beatForRoom } from "./museum.js";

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

export const BEAT_VOTE_MS = 20_000; // online vote window

export function createGameState() {
  return {
    phase: "PAST",                 // PAST → COLLAPSE → RESCUE → ENDING
    rooms: MUSEUM.rooms.map(() => ({ restored: false })),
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
  const playerCount = Math.max(1, ctx.playerCount ?? 1);

  switch (action?.type) {
    case "core:restore": {
      const i = action.roomIndex;
      const next = state.rooms.findIndex((r) => !r.restored);
      if (!Number.isInteger(i) || i !== next || i >= ROOM_COUNT - 1) return fail("Cette salle n'est pas encore accessible.");
      if (state.pendingBeat) return fail("Un choix est en attente.");
      state.rooms[i].restored = true;
      if (state.phase === "COLLAPSE") { state.phase = "RESCUE"; state.scores.rescued++; }

      const events = [{ type: "room:restored", roomIndex: i, by: playerId }];
      const beatId = beatForRoom(i);
      if (beatId) {
        const deadline = playerCount > 1 ? now + BEAT_VOTE_MS : null;
        state.pendingBeat = { beatId, votes: {}, order: [], deadline };
        events.push({ type: "beat:open", beatId, roomIndex: i, deadline, durationMs: deadline ? BEAT_VOTE_MS : null });
      } else {
        finishRoom(state, i, events);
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
      if (majority) return { ok: true, events: resolveBeat(state, majority[0], now) };
      if (voters >= playerCount) return { ok: true, events: resolveBeat(state, pluralityWinner(pb), now) };
      return { ok: true, events: [] }; // live counts travel via game:state
    }

    case "memory:revive": {
      const found = findExhibit(action.exhibitId);
      if (!found) return fail("Souvenir inconnu.");
      if (found.roomIndex > reachableRoom(state)) return fail("Cette salle n'est pas encore accessible.");
      if (state.revived[action.exhibitId]) return { ok: true, events: [] };
      state.revived[action.exhibitId] = true;
      return { ok: true, events: [{ type: "memory:revived", exhibitId: action.exhibitId, roomIndex: found.roomIndex, by: playerId }] };
    }

    case "game:restart": {
      if (state.phase !== "ENDING") return fail("La partie n'est pas terminée.");
      Object.assign(state, createGameState());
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
export function expireBeat(state, beatId, now = Date.now()) {
  const pb = state.pendingBeat;
  if (!pb || pb.beatId !== beatId) return { ok: false, events: [] };
  const optionId = pb.order.length ? pluralityWinner(pb) : BEATS[beatId].options[0].id;
  return { ok: true, events: resolveBeat(state, optionId, now, true) };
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

function resolveBeat(state, optionId, now, timedOut = false) {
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
  finishRoom(state, beat.roomIndex, events);
  return events;
}

// After a room's core (and beat) are done: open its door, advance the story.
function finishRoom(state, i, events) {
  if (i < state.doors.length) state.doors[i] = true;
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
