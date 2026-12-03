// Solo walkthrough of the whole story through the shared reducer (no server needed).
// Run: node server/test/solo.mjs
import assert from "node:assert/strict";
import { applyAction, createGameState, positionActions, spotWorld, PUZZLE_SPOTS } from "../../shared/game.js";
import { MUSEUM } from "../../shared/museum.js";

let now = 1_000_000;
const g = createGameState();
const act = (a, trusted = false) => applyAction(g, a, "solo", { playerIds: ["solo"], now, trusted });
const ok = (a, t) => { const r = act(a, t); assert.ok(r.ok, `${a.type}/${a.action}: ${r.error}`); return r; };
const vote = (b, o) => ok({ type: "beat:vote", beatId: b, optionId: o });

// Room 0 — timeline: wrong order is refused, chronological order solves it
assert.equal(act({ type: "core:restore", roomIndex: 0 }).ok, false, "core locked before the puzzle");
const byYear = [...MUSEUM.rooms[0].exhibits].sort((a, b) => a.year - b.year);
const wrong = ok({ type: "memory:revive", exhibitId: byYear[2].id });
assert.equal(wrong.events[0].result, "wrong");
for (const e of byYear) ok({ type: "memory:revive", exhibitId: e.id });
assert.equal(g.rooms[0].puzzle.status, "solved");
ok({ type: "core:restore", roomIndex: 0 }); vote("B1", "open");
assert.equal(g.rooms[1].puzzle.status, "active");

// Room 1 — decoder (solo: same player reads and types)
assert.equal(act({ type: "core:restore", roomIndex: 1 }).ok, false);
const seq = g.rooms[1].puzzle.data.seq;
ok({ type: "puzzle:action", roomIndex: 1, action: "press", payload: { symbol: (seq[0] + 1) % 6 } });
assert.equal(g.rooms[1].puzzle.data.errors, 1);
for (const s of seq) ok({ type: "puzzle:action", roomIndex: 1, action: "press", payload: { symbol: s } });
assert.equal(g.rooms[1].puzzle.status, "solved");
ok({ type: "core:restore", roomIndex: 1 }); vote("B2", "human");

// Room 2 — plates: clients can't fake a step; standing on both within 8 s solves it
assert.equal(act({ type: "puzzle:action", roomIndex: 2, action: "step", payload: { plate: 0 } }).ok, false);
for (const i of [0, 1]) {
  const [x, z] = spotWorld(2, PUZZLE_SPOTS.plates[i]);
  for (const a of positionActions(g, 2, x, z, now)) ok(a, true);
  now += 3000;
}
assert.equal(g.rooms[2].puzzle.status, "solved");
ok({ type: "core:restore", roomIndex: 2 }); vote("B3", "refuse");
assert.equal(g.phase, "COLLAPSE");

// Room 3 — rescue: entering starts the clock, drones guard shards
const [ex, ez] = spotWorld(3, [0, 12]);
for (const a of positionActions(g, 3, ex, ez, now)) ok(a, true);
assert.ok(g.rooms[3].puzzle.data.deadline);
const [sx, sz] = spotWorld(3, PUZZLE_SPOTS.shards[0]);
assert.equal(positionActions(g, 3, sx, sz, now).length, 0, "guarded shard can't be picked");
assert.equal(act({ type: "puzzle:action", roomIndex: 3, action: "extend" }).ok, false, "extend needs the phone");
ok({ type: "device:sensor", kind: "shake" });
assert.equal(g.rooms[3].puzzle.data.extensions, 1);
for (let i = 0; i < 4; i++) {
  ok({ type: "puzzle:action", roomIndex: 3, action: "droneHit", payload: { drone: i } });
  const [x, z] = spotWorld(3, PUZZLE_SPOTS.shards[i]);
  for (const a of positionActions(g, 3, x, z, now)) ok(a, true);
}
assert.equal(g.scores.rescued, 4);
assert.equal(g.rooms[3].puzzle.status, "solved");
ok({ type: "core:restore", roomIndex: 3 }); vote("B4", "rewrite");
assert.equal(g.phase, "ENDING");
console.log("ending:", g.ending, g.scores);

// Timeout path: a fresh rescue that runs out is solved with +1 chaos
const g2 = createGameState(["solo"]);
g2.rooms[3].puzzle = { type: "rescue", status: "active", data: null };
const ctx = (t) => ({ playerIds: ["solo"], now: t, trusted: true });
applyAction(g2, { type: "puzzle:action", roomIndex: 3, action: "start" }, "solo", ctx(0));
assert.equal(applyAction(g2, { type: "puzzle:action", roomIndex: 3, action: "expire" }, "solo", ctx(1000)).quiet, true);
applyAction(g2, { type: "puzzle:action", roomIndex: 3, action: "expire" }, "solo", ctx(90_001));
assert.equal(g2.rooms[3].puzzle.status, "solved");
assert.equal(g2.scores.chaos, 1);
console.log("solo walkthrough OK");
