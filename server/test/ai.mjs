// AI gateway test (no network): every fallback path + "lines change with choices".
// Usage: node server/test/ai.mjs
import assert from "node:assert/strict";
import { applyAction, createGameState } from "../../shared/game.js";

import { MUSEUM } from "../../shared/museum.js";

process.env.AI_LOG = "0";
const { getGuide } = await import("../src/ai/gateway.js");

function gameAfter(picks) {
  const g = createGameState();
  picks.forEach((optionId, i) => {
    for (const e of MUSEUM.rooms[i].exhibits) g.revived[e.id] = true;
    g.expeditions[i].completed = true;
    g.rooms[i].puzzle.status = "solved"; // puzzles are covered by solo.mjs / mp.mjs
    applyAction(g, { type: "core:restore", roomIndex: i });
    applyAction(g, { type: "beat:vote", beatId: `B${i + 1}`, optionId });
  });
  return g;
}
const setEnv = (env) => {
  for (const k of ["AI_PROVIDER", "AI_API_KEY", "AI_MOCK_DELAY_MS", "AI_MOCK_MODE", "AI_TIMEOUT_MS"]) delete process.env[k];
  Object.assign(process.env, env);
};

// 1. provider none → scripted
setEnv({ AI_PROVIDER: "none" });
let g = await getGuide("beat", gameAfter(["open"]), { beatId: "B1", roomIndex: 0, rateKey: "t1" });
assert.equal(g.source, "script");
assert.match(g.lines[0], /Ouvert à toutes et tous/);

// 2. provider set but no key → scripted
setEnv({ AI_PROVIDER: "anthropic" });
g = await getGuide("beat", gameAfter(["open"]), { beatId: "B1", roomIndex: 0, rateKey: "t2" });
assert.equal(g.source, "script");

// 3. mock → AI lines that change with the choice, sanitized
setEnv({ AI_PROVIDER: "mock" });
const a = await getGuide("beat", gameAfter(["open"]), { beatId: "B1", roomIndex: 0, rateKey: "t3" });
const b = await getGuide("beat", gameAfter(["protect"]), { beatId: "B1", roomIndex: 0, rateKey: "t3" });
assert.equal(a.source, "ai");
assert.notEqual(a.lines[0], b.lines[0]);
assert.ok(a.lines.every((l) => !/[<>]/.test(l) && l.length <= 160), "HTML stripped, length capped");
assert.equal(a.speaker, "Guide");
const c = await getGuide("collapse", gameAfter(["protect", "ai", "grant"]), { roomIndex: 2, rateKey: "t3" });
assert.equal(c.speaker, "ORACLE");
assert.equal(c.mood, "cold");

// 4. invalid JSON → scripted
setEnv({ AI_PROVIDER: "mock", AI_MOCK_MODE: "invalid" });
g = await getGuide("ending", gameAfter(["open", "human", "refuse", "negotiate"]), { roomIndex: 4, rateKey: "t4" });
assert.equal(g.source, "script");
assert.equal(g.speaker, "Épilogue");
assert.match(g.lines[0], /2046/);

// 5. slow provider → falls back at the timeout (default 4 s)
setEnv({ AI_PROVIDER: "mock", AI_MOCK_DELAY_MS: "6000" });
let t0 = Date.now();
g = await getGuide("beat", gameAfter(["open"]), { beatId: "B1", roomIndex: 0, rateKey: "t5" });
const took = Date.now() - t0;
assert.equal(g.source, "script");
assert.ok(took >= 3900 && took < 4600, `fell back after ${took} ms`);

// 6. rate limit: more than 10 calls/min for one room → scripted
setEnv({ AI_PROVIDER: "mock" });
const results = [];
for (let i = 0; i < 12; i++) results.push((await getGuide("room", gameAfter([]), { roomIndex: 0, rateKey: "t6" })).source);
assert.deepEqual(results.slice(0, 10), Array(10).fill("ai"));
assert.deepEqual(results.slice(10), ["script", "script"]);

console.log(`ai test OK (timeout fallback after ${took} ms)`);
