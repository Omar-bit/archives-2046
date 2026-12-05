// Vercel function for the live site: the same /api/npc the game server offers, forwarding
// questions to the deployed AI service (AI_SERVICE_URL). Any failure answers 503 and the
// client falls back to the character's written line.
import { askNpc, parseNpcRequest, npcRateOk, npcIds, npcServiceReady } from "../server/src/npcs.js";

export default async function handler(req, res) {
  if (req.method === "GET") return res.status(200).json({ ready: await npcServiceReady(), npcs: npcIds() });
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method_not_allowed" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body;
  const q = parseNpcRequest(body);
  if (!q) return res.status(400).json({ ok: false, error: "bad_request" });
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0] || "anon";
  if (!npcRateOk(`ip:${ip}`)) return res.status(429).json({ ok: false, error: "rate_limited" });
  const r = await askNpc(q);
  res.status(r.ok ? 200 : 503).json(r);
}
