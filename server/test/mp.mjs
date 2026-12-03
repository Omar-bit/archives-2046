// Multiplayer smoke test: two socket clients create/join, move, and play the whole story.
// Usage: start the server (PORT=3001 by default), then `node server/test/mp.mjs [url]`.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spotWorld, PUZZLE_SPOTS } from "../../shared/game.js";
import { MUSEUM } from "../../shared/museum.js";

import { EXPEDITIONS, expeditionPoint } from "../../shared/expeditions.js";

const require = createRequire(new URL("../../client/package.json", import.meta.url));
const { io } = require("socket.io-client");
const URL_ = process.argv[2] || "http://localhost:3001";

const connect = () => new Promise((res, rej) => {
  const s = io(URL_, { transports: ["websocket"], forceNew: true });
  s.events = []; s.state = null;
  s.on("game:event", (e) => s.events.push(e));
  s.on("game:state", (g) => (s.state = g));
  s.once("connect", () => res(s));
  s.once("connect_error", rej);
});
const emit = (s, ev, data) => new Promise((res) => s.emit(ev, data, res));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 3000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (fn()) return; await wait(20); }
  throw new Error("timeout waiting for condition");
};

const a = await connect(), b = await connect();
const created = await emit(a, "room:create", { name: "Ada" });
assert.ok(created.ok);
const joined = await emit(b, "room:join", { name: "Bob", code: created.code });
assert.ok(joined.ok);
assert.equal(joined.state.game.phase, "PAST");
a.emit("player:move", [1, -3, 0, 0]);
const ids = { a: created.playerId, b: joined.playerId };
const sockOf = (pid) => (pid === ids.a ? a : b);
const moveTo = async (s, room, spot) => { const [x, z] = spotWorld(room, spot); s.emit("player:move", [x, z, 0, room]); await wait(60); };

// Co-op puzzles: each one needs both players.
async function solvePuzzle(i) {
  await waitFor(() => a.state?.rooms[i].puzzle.status === "active" && a.state.rooms[i].puzzle.data);
  const blocked = await emit(a, "game:action", { type: "core:restore", roomIndex: i });
  assert.equal(blocked.ok, false, `core ${i} locked until its puzzle is solved`);
  if (i === 0) {
    // timeline: cards are split between the players, revive them in chronological order
    await waitFor(() => Object.keys(a.state.rooms[0].puzzle.data.hands).length === 2);
    const hands = a.state.rooms[0].puzzle.data.hands;
    assert.ok(hands[ids.a].length >= 2 && hands[ids.b].length >= 2, "cards dealt to both players");
    const years = [...MUSEUM.rooms[0].exhibits].sort((x, y) => x.year - y.year);
    const holder = (id) => Object.keys(hands).find((p) => hands[p].includes(id));
    const other = holder(years[0].id) === ids.a ? b : a;
    assert.equal((await emit(other, "game:action", { type: "memory:revive", exhibitId: years[0].id })).ok, false, "only the holder can revive a card");
    for (const e of years) assert.ok((await emit(sockOf(holder(e.id)), "game:action", { type: "memory:revive", exhibitId: e.id })).ok);
  } else if (i === 1) {
    // decoder: the listener sees the sequence, the other player types it
    const viewer = a.state.rooms[1].puzzle.data.viewer;
    const [listener, typist] = viewer === ids.a ? [a, b] : [b, a];
    await waitFor(() => listener.state.rooms[1].puzzle.data.seq);
    assert.equal(typist.state.rooms[1].puzzle.data.seq, null, "sequence hidden from the typist");
    const seq = listener.state.rooms[1].puzzle.data.seq;
    // phones: the listener's chrono-device shows the signal, the typist's doesn't
    for (const [sock, wantClue] of [[listener, true], [typist, false]]) {
      const dev = await connect();
      let st = null; dev.on("device:state", (x) => (st = x));
      assert.ok((await emit(dev, "device:join", { code: created.code, pid: sock === a ? ids.a : ids.b })).ok);
      await waitFor(() => st);
      assert.equal(!!st.clue, wantClue, "decoder clue only on the listener's phone");
      if (wantClue) assert.equal(st.clue.length, 4);
      dev.close();
    }
    assert.equal((await emit(listener, "game:action", { type: "puzzle:action", roomIndex: 1, action: "press", payload: { symbol: seq[0] } })).ok, false);
    for (let round = 1; round <= 3; round++) {
      await waitFor(() => listener.state.rooms[1].puzzle.data.round === round);
      for (const s of [...listener.state.rooms[1].puzzle.data.seq]) assert.ok((await emit(typist, "game:action", { type: "puzzle:action", roomIndex: 1, action: "press", payload: { symbol: s } })).ok);
  }
  } else if (i === 2) {
    // plates: clients can't claim a step; both must stand on a plate at the same time
    assert.equal((await emit(a, "game:action", { type: "puzzle:action", roomIndex: 2, action: "step", payload: { plate: 0 } })).ok, false);
    assert.equal(a.state.rooms[2].puzzle.data.n, 2);
    await moveTo(a, 2, PUZZLE_SPOTS.plates[0]);
    await moveTo(b, 2, PUZZLE_SPOTS.plates[1]);
  } else if (i === 3) {
    // rescue: a shoots the drones, b walks over the freed shards
    await moveTo(a, 3, [0, 12]);
    await waitFor(() => a.state.rooms[3].puzzle.data.deadline);
    // a paired phone shakes: +10 s (debounced: two quick shakes count once)
    const phone = await connect();
    const cmds = []; phone.on("device:command", (c) => cmds.push(c));
    assert.ok((await emit(phone, "device:join", { code: created.code, pid: ids.b })).ok);
    const d0 = a.state.rooms[3].puzzle.data.deadline;
    phone.emit("device:sensor", { kind: "shake" }); phone.emit("device:sensor", { kind: "shake" });
    await waitFor(() => a.state.rooms[3].puzzle.data.extensions === 1);
    await wait(100);
    assert.equal(a.state.rooms[3].puzzle.data.extensions, 1);
    assert.equal(a.state.rooms[3].puzzle.data.deadline, d0 + 10_000);
    await waitFor(() => cmds.some((c) => c.kind === "pulse"));
    assert.equal((await emit(phone, "device:join", { code: created.code, pid: "nobody" })).ok, false);
    phone.close();
    for (let k = 0; k < 4; k++) {
      await moveTo(b, 3, PUZZLE_SPOTS.shards[k]); // guarded: nothing happens
      assert.equal(a.state.rooms[3].puzzle.data.collected[k], false);
      assert.ok((await emit(a, "game:action", { type: "puzzle:action", roomIndex: 3, action: "droneHit", payload: { drone: k } })).ok);
      b.emit("player:move", [0, 0, 0, 0]); await wait(30);
      await moveTo(b, 3, PUZZLE_SPOTS.shards[k]);
    }
  }
  await waitFor(() => a.state.rooms[i].puzzle.status === "solved");
}

// [beatId, voteA, voteB] — split votes are decided by the earliest vote
const plan = [["B1", "open", "open"], ["B2", "human", "ai"], ["B3", "refuse", "refuse"], ["B4", "negotiate", "negotiate"]];
for (let i = 0; i < plan.length; i++) {
  const [beatId, va, vb] = plan[i];
  const def = EXPEDITIONS[i];
  const missionMove = async (sock, point) => { const [x, z] = expeditionPoint(i, point); sock.emit("player:move", [x, z, 0, i]); await wait(90); };
  const missionAction = async (sock, rest) => { const result = await emit(sock, "game:action", { type: "expedition:interact", era: i, ...rest }); assert.ok(result.ok, result.error); };
  await missionMove(a, def.npcs[0].pos);
  await missionAction(a, { kind: "accept", approach: "listen" });
  for (const task of def.tasks) {
    await missionMove(b, task.pos);
    await missionAction(b, { kind: "task", taskId: task.id, value: task.mode === "tune" ? task.target : task.mode === "choice" ? task.correct : task.sequence });
  }
  await missionMove(a, def.npcs[0].pos);
  await missionAction(a, { kind: "finish" });
  await waitFor(() => b.state.expeditions[i].completed);
  await solvePuzzle(i);
  if (i > 0) for (const e of MUSEUM.rooms[i].exhibits.slice(0, 3)) {
    assert.ok((await emit(a, "game:action", { type: "memory:revive", exhibitId: e.id })).ok);
  }
  const r = await emit(a, "game:action", { type: "core:restore", roomIndex: i });
  assert.ok(r.ok, `restore ${i}: ${r.error}`);
  await waitFor(() => b.events.some((e) => e.type === "beat:open" && e.beatId === beatId));
  assert.equal(b.state.doors[i], false, "door stays closed until the beat resolves");

  const blocked = await emit(b, "game:action", { type: "core:restore", roomIndex: i + 1 });
  assert.equal(blocked.ok, false, "no restore while a beat is pending");

  assert.ok((await emit(a, "game:action", { type: "beat:vote", beatId, optionId: va })).ok);
  await waitFor(() => b.state.pendingBeat?.votes && Object.keys(b.state.pendingBeat.votes).length === 1);
  assert.ok((await emit(b, "game:action", { type: "beat:vote", beatId, optionId: vb })).ok);
  await waitFor(() => a.events.some((e) => e.type === "beat:resolved" && e.beatId === beatId));
  const resolved = a.events.find((e) => e.type === "beat:resolved" && e.beatId === beatId);
  assert.equal(resolved.optionId, va);
  assert.equal(a.state.doors[i], true);
  if (i === 2) assert.ok(a.events.some((e) => e.type === "collapse"), "collapse after B3");
}

await waitFor(() => b.events.some((e) => e.type === "ending:reveal"));
assert.equal(b.state.phase, "ENDING");
assert.equal(b.state.ending, "ALLIANCE");
assert.equal(b.state.choices.length, 4);
assert.equal(b.state.scores.rescued, 4);

// 2046 message wall: one moderated message per player per game, pushed to everyone
const wallSeen = []; b.on("wall:new", (m) => wallSeen.push(m));
const stamp = `Merci les archivistes ${Date.now() % 100000}`;
assert.equal((await emit(a, "wall:submit", { text: "espèce de connard" })).ok, false, "moderated");
assert.equal((await emit(a, "wall:submit", { text: "ok" })).ok, false, "too short");
const posted = await emit(a, "wall:submit", { text: stamp });
assert.ok(posted.ok, posted.error);
assert.equal(posted.message.ending, "ALLIANCE");
assert.equal((await emit(a, "wall:submit", { text: "Encore un message" })).ok, false, "one per player per game");
await waitFor(() => wallSeen.some((m) => m.text === stamp));
const listed = await (await fetch(`${URL_}/api/wall?limit=5`)).json();
assert.equal(listed.messages[0].text, stamp, "newest first");

// AI guide over the socket: same moment → same answer for every player (one call per room)
const ga = await emit(a, "guide:request", { trigger: "beat", beatId: "B2", roomIndex: 1 });
const gb = await emit(b, "guide:request", { trigger: "beat", beatId: "B2", roomIndex: 1 });
assert.ok(Array.isArray(ga.lines) && ga.lines.length > 0, "guide lines");
assert.ok(["ai", "script"].includes(ga.source));
assert.deepEqual(ga, gb);
const ge = await emit(a, "guide:request", { trigger: "ending", roomIndex: 4 });
assert.equal(ge.speaker, "Épilogue");
assert.equal(await emit(a, "guide:request", { trigger: "hack" }), null);
console.log(`guide source: ${ga.source} · "${ga.lines[0]}"`);

// AI guide over HTTP (solo with a server)
const post = (body) => fetch(`${URL_}/api/guide`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const solo = await (await post({ trigger: "collapse", roomIndex: 2, game: b.state })).json();
assert.equal(solo.speaker, "ORACLE");
assert.ok(solo.lines.length > 0);
assert.equal((await post({ trigger: "beat", beatId: "B9", game: {} })).status, 400);
assert.equal((await post({ trigger: "room", game: "<script>" })).status, 400);

// Bad payloads are rejected, not crashing
assert.equal((await emit(a, "game:action", { type: "beat:vote", beatId: "B9", optionId: "x" })).ok, false);
assert.equal((await emit(a, "game:action", null)).ok, false);

// Restart
assert.ok((await emit(b, "game:action", { type: "game:restart" })).ok);
await waitFor(() => a.state.phase === "PAST" && a.state.ending === null);
await solvePuzzle(0);

assert.equal((await emit(b, "wall:submit", { text: "Trop tôt pour écrire" })).ok, false, "wall only in ENDING");

// Timeout: one vote only, the timer (20 s) picks it
const def0 = EXPEDITIONS[0];
for (const [point, action] of [[def0.npcs[0].pos, { kind: "accept" }], ...def0.tasks.map((t) => [t.pos, { kind: "task", taskId: t.id, value: t.mode === "tune" ? t.target : t.mode === "choice" ? t.correct : t.sequence }]), [def0.npcs[0].pos, { kind: "finish" }]]) {
  const [x, z] = expeditionPoint(0, point); a.emit("player:move", [x, z, 0, 0]); await wait(90);
  assert.ok((await emit(a, "game:action", { type: "expedition:interact", era: 0, ...action })).ok);
}
assert.ok((await emit(a, "game:action", { type: "core:restore", roomIndex: 0 })).ok);
await emit(b, "game:action", { type: "beat:vote", beatId: "B1", optionId: "protect" });
a.events.length = 0;
console.log("waiting for the 20 s vote timer…");
await waitFor(() => a.events.some((e) => e.type === "beat:resolved"), 23000);
const timed = a.events.find((e) => e.type === "beat:resolved");
assert.equal(timed.optionId, "protect");
assert.equal(timed.timedOut, true);

a.close(); b.close();
console.log("mp test OK");
process.exit(0);
