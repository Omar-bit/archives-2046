// Solo walkthrough of the whole story through the shared reducer (no server needed).
// Run: node server/test/solo.mjs
import assert from "node:assert/strict";
import { applyAction, createGameState, positionActions, spotWorld, PUZZLE_SPOTS } from "../../shared/game.js";
import { MUSEUM } from "../../shared/museum.js";

import { EXPEDITIONS, expeditionPoint } from "../../shared/expeditions.js";
let location = [0, -4];
let now = 1_000_000;
const g = createGameState();
const act = (a, trusted = false) => applyAction(g, a, "solo", { playerIds: ["solo"], now, trusted, positions: { solo: location } });
const ok = (a, t) => { const r = act(a, t); assert.ok(r.ok, `${a.type}/${a.action}: ${r.error}`); return r; };
const vote = (b, o) => ok({ type: "beat:vote", beatId: b, optionId: o });

function expedition(i) {
  const def = EXPEDITIONS[i];
  const send = (rest) => ({ type: "expedition:interact", era: i, ...rest });
  location = [0, -4];
  assert.equal(act(send({ kind: "accept" })).ok, false, "remote mission activation blocked");
  location = expeditionPoint(i, def.npcs[0].pos);
  ok(send({ kind: "accept", approach: "listen" }));
  assert.equal(act(send({ kind: "finish" })).ok, false, "cannot skip operations");
  for (const task of def.tasks) {
    location = expeditionPoint(i, task.pos);
    assert.equal(act(send({ kind: "task", taskId: task.id, value: -1 })).ok, false);
    const value = task.mode === "tune" ? task.target : task.mode === "choice" ? task.correct : task.sequence;
    ok(send({ kind: "task", taskId: task.id, value }));
    ok(send({ kind: "task", taskId: task.id, value }));
  }
  assert.equal(g.expeditions[i].tasks.length, 3, "duplicate operations never count twice");
  location = expeditionPoint(i, def.npcs[0].pos);
  ok(send({ kind: "finish" }));
  assert.equal(g.expeditions[i].completed, true);
}
expedition(0);

// Room 0 — timeline: wrong order is refused, chronological order solves it
assert.equal(act({ type: "core:restore", roomIndex: 0 }).ok, false, "core locked before the puzzle");
const byYear = [...MUSEUM.rooms[0].exhibits].sort((a, b) => a.year - b.year);
const wrong = ok({ type: "memory:revive", exhibitId: byYear[2].id });
assert.equal(wrong.events[0].result, "wrong");
for (const e of byYear) ok({ type: "memory:revive", exhibitId: e.id });
assert.equal(g.rooms[0].puzzle.status, "solved");
ok({ type: "core:restore", roomIndex: 0 }); vote("B1", "open");
assert.equal(g.rooms[1].puzzle.status, "active");

expedition(1);

// Room 1 — decoder (solo: same player reads and types)
assert.equal(act({ type: "core:restore", roomIndex: 1 }).ok, false);
const seq = g.rooms[1].puzzle.data.seq;
ok({ type: "puzzle:action", roomIndex: 1, action: "press", payload: { symbol: (seq[0] + 1) % 6 } });
assert.equal(g.rooms[1].puzzle.data.errors, 1);
while (g.rooms[1].puzzle.status !== "solved") for (const s of [...g.rooms[1].puzzle.data.seq]) ok({ type: "puzzle:action", roomIndex: 1, action: "press", payload: { symbol: s } });
assert.equal(g.rooms[1].puzzle.status, "solved");
assert.equal(act({ type: "core:restore", roomIndex: 1 }).ok, false, "exploration required after puzzle");
for (const e of MUSEUM.rooms[1].exhibits.slice(0, 3)) ok({ type: "memory:revive", exhibitId: e.id });
ok({ type: "core:restore", roomIndex: 1 }); vote("B2", "human");

expedition(2);

// Room 2 — plates: clients can't fake a step; standing on both within 8 s solves it
assert.equal(act({ type: "puzzle:action", roomIndex: 2, action: "step", payload: { plate: 0 } }).ok, false);
for (const i of [0, 1]) {
  const [x, z] = spotWorld(2, PUZZLE_SPOTS.plates[i]);
  for (const a of positionActions(g, 2, x, z, now)) ok(a, true);
  now += 3000;
}
assert.equal(g.rooms[2].puzzle.status, "solved");
for (const e of MUSEUM.rooms[2].exhibits.slice(0, 3)) ok({ type: "memory:revive", exhibitId: e.id });
ok({ type: "core:restore", roomIndex: 2 }); vote("B3", "refuse");
assert.equal(g.phase, "COLLAPSE");

expedition(3);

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
for (const e of MUSEUM.rooms[3].exhibits.slice(0, 3)) ok({ type: "memory:revive", exhibitId: e.id });
ok({ type: "core:restore", roomIndex: 3 }); vote("B4", "rewrite");
assert.equal(g.phase, "ENDING");
assert.equal(g.ending, "ALLIANCE", "cooperative route wins the challenge");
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

// Two players leaving one behind must restore the solo traversal window.
const { plates } = await import("../../shared/puzzles/plates.js");
const plateData = plates.init(["a", "b"]);
assert.equal(plates.refresh(plateData, ["a"]), true);
assert.equal(plateData.windowMs, 12000);
console.log("disconnect recovery OK");
