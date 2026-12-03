// Multiplayer smoke test: two socket clients create/join, move, and play the whole story.
// Usage: start the server (PORT=3001 by default), then `node server/test/mp.mjs [url]`.
import { createRequire } from "node:module";
import assert from "node:assert/strict";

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

// [beatId, voteA, voteB] — split votes are decided by the earliest vote
const plan = [["B1", "open", "open"], ["B2", "human", "ai"], ["B3", "refuse", "refuse"], ["B4", "negotiate", "negotiate"]];
for (let i = 0; i < plan.length; i++) {
  const [beatId, va, vb] = plan[i];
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

// Bad payloads are rejected, not crashing
assert.equal((await emit(a, "game:action", { type: "beat:vote", beatId: "B9", optionId: "x" })).ok, false);
assert.equal((await emit(a, "game:action", null)).ok, false);

// Restart
assert.ok((await emit(b, "game:action", { type: "game:restart" })).ok);
await waitFor(() => a.state.phase === "PAST" && a.state.ending === null);

// Timeout: one vote only, the timer (20 s) picks it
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
