// AI guide gateway: call the provider with a timeout, validate the JSON, and ALWAYS
// return something playable. The game never waits on, or depends on, the LLM.
//   getGuide(trigger, game, { roomIndex, beatId, playerNames, rateKey })
//   → { lines: string[], mood, speaker, source: "ai" | "script" }
import { scriptedGuide, MOODS } from "../../../shared/guide.js";
import { complete, providerConfig } from "./provider.js";
import { buildPrompt } from "./prompts.js";

const MAX_LINES = 3, MAX_CHARS = 160, RATE_PER_MIN = 10;
const calls = new Map(); // rateKey -> timestamps (ms) of AI calls in the last minute

export function aiStatus() {
  const { name, model, timeoutMs } = providerConfig();
  return { provider: name, model: name === "none" ? null : model, timeoutMs };
}

export async function getGuide(trigger, game, params = {}) {
  const fallback = scriptedGuide(trigger, game, params);
  const { name, timeoutMs } = providerConfig();
  if (name === "none") return fallback;
  if (!allowCall(params.rateKey || "global")) { log(trigger, "rate-limited"); return fallback; }

  const { system, user } = buildPrompt(trigger, game, params);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const raw = await Promise.race([
      complete({ system, user, signal: ctrl.signal }),
      new Promise((_, rej) => ctrl.signal.addEventListener("abort", () => rej(new Error("timeout"))))
    ]);
    const parsed = validate(raw);
    if (!parsed) { log(trigger, "invalid JSON"); return fallback; }
    log(trigger, `ok in ${Date.now() - t0} ms`);
    return { ...parsed, speaker: fallback.speaker, source: "ai" };
  } catch (err) {
    log(trigger, `fallback (${err.message})`);
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

function allowCall(key) {
  const now = Date.now();
  const recent = (calls.get(key) || []).filter((t) => now - t < 60_000);
  if (recent.length >= RATE_PER_MIN) { calls.set(key, recent); return false; }
  recent.push(now);
  calls.set(key, recent);
  if (calls.size > 500) for (const [k, v] of calls) if (!v.some((t) => now - t < 60_000)) calls.delete(k);
  return true;
}

// Strict validation: {"lines": [1..3 non-empty strings], "mood": one of MOODS}
export function validate(raw) {
  if (typeof raw !== "string") return null;
  const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let data;
  try { data = JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
  if (!data || !Array.isArray(data.lines)) return null;
  const lines = data.lines.filter((l) => typeof l === "string").map(clean).filter(Boolean).slice(0, MAX_LINES);
  if (!lines.length) return null;
  const mood = MOODS.includes(data.mood) ? data.mood : null;
  if (!mood) return null;
  return { lines, mood };
}

// Strip HTML/markdown/control chars and cap the length (on a word boundary).
export function clean(text) {
  let t = text
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "")
    .replace(/[*_`#]+/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length > MAX_CHARS) {
    const cut = t.slice(0, MAX_CHARS - 1);
    t = `${cut.slice(0, Math.max(cut.lastIndexOf(" "), MAX_CHARS - 30))}…`;
  }
  return t;
}

function log(trigger, msg) {
  if (process.env.AI_LOG !== "0") console.log(`[ai] ${trigger}: ${msg}`);
}
