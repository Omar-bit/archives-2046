// Intelligent NPC dialogue: the game's characters answer free questions through the
// museum-ai-service (Groq or a local model). This file is the "retrieval" side the service asks
// for: it builds the passages each character may use from the game's own content, keeps answers
// in the character's era, and never blocks the game (the client falls back to scripted lines).
import { EXPEDITIONS } from "../../shared/expeditions.js";
import { TN_FACTS, TN_PEOPLE } from "../../client/src/game/tunisia.js";

const URL_ = () => (process.env.AI_SERVICE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const TIMEOUT_MS = Number(process.env.NPC_TIMEOUT_MS || 12000);

const slug = (name) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");

// npc_id -> { year, passages }
const NPCS = new Map();
EXPEDITIONS.forEach((e) => {
  const year = parseInt(e.year, 10);
  const base = [
    { text: `${e.title} (${e.location}, ${e.year}). ${e.intro}`, source: `game_world_${e.year}`, year },
    { text: `Les opérations de cette mission : ${e.tasks.map((t) => `${t.title} (${t.clue})`).join(" ; ")}`, source: `game_tasks_${e.year}`, year }
  ];
  e.npcs.forEach((n) => NPCS.set(slug(n.name.replace(/^Dr /, "dr ")), {
    year, passages: [...base, { text: `${n.name}, ${n.role}. ${n.greeting} ${n.answer}`, source: `game_npc_${slug(n.name)}`, year }]
  }));
});
const tnFacts = TN_FACTS.map((f) => ({ text: `${f.title}. ${f.text}`, source: `tn_${f.id}`, year: 2026 }));
const tnId = { amine: "amine", sana: "sana", hedi: "hedi" };
for (const [k, p] of Object.entries(TN_PEOPLE)) {
  NPCS.set(tnId[k], { year: 2026, passages: [{ text: `${p.name}, ${p.role} à Sidi Bou Saïd. ${p.hello} ${p.after}`, source: `game_npc_${k}`, year: 2026 }, ...tnFacts] });
}

export const npcIds = () => [...NPCS.keys()];

// crude relevance: passages sharing the most words with the question first (max 3)
function pick(passages, question) {
  const words = new Set(question.toLowerCase().split(/\W+/).filter((w) => w.length > 3));
  const score = (p) => p.text.toLowerCase().split(/\W+/).filter((w) => words.has(w)).length;
  const [first, ...rest] = passages; // the character's own world always goes first
  return [first, ...rest.sort((a, b) => score(b) - score(a)).slice(0, 2)];
}

const rate = new Map();
export function npcRateOk(key) {
  const now = Date.now(), r = rate.get(key) || { at: 0, n: 0, win: now };
  if (now - r.win > 60_000) { r.win = now; r.n = 0; }
  if (now - r.at < 1200 || r.n >= 30) return false;
  r.at = now; r.n++; rate.set(key, r);
  if (rate.size > 5000) rate.clear();
  return true;
}

export function parseNpcRequest(body) {
  const npcId = String(body?.npcId || "");
  const question = typeof body?.question === "string" ? body.question.trim().slice(0, 300) : "";
  if (!NPCS.has(npcId) || question.length < 2) return null;
  const history = (Array.isArray(body.history) ? body.history : []).slice(-8)
    .filter((h) => h && (h.role === "user" || h.role === "assistant") && typeof h.content === "string")
    .map((h) => ({ role: h.role, content: h.content.slice(0, 400) }));
  return { npcId, question, history };
}

// Resolves { ok: true, text } or { ok: false, error }: never throws. One retry on a temporary
// failure (the cloud model sometimes needs a second connection attempt).
export async function askNpc(q) {
  const first = await askOnce(q);
  if (first.ok || !["model_unavailable", "provider_error", "unreachable", "http_502"].includes(first.error)) return first;
  return askOnce(q);
}

async function askOnce({ npcId, question, history }) {
  const npc = NPCS.get(npcId);
  try {
    const r = await fetch(`${URL_()}/api/v1/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ npc_id: npcId, question, history, context: pick(npc.passages, question) }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok || !body.text) return { ok: false, error: body.error?.code || `http_${r.status}` };
    return { ok: true, text: body.text, status: body.status };
  } catch (e) {
    return { ok: false, error: e.name === "TimeoutError" ? "timeout" : "unreachable" };
  }
}

export async function npcServiceReady() {
  try { const r = await fetch(`${URL_()}/ready`, { signal: AbortSignal.timeout(2000) }); return r.ok; } catch { return false; }
}
