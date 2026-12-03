// One adapter per LLM provider, selected by env. Each returns the model's raw text
// (expected to be JSON) and respects the AbortSignal used for the timeout.
//   AI_PROVIDER = anthropic | openai | gemini | groq | mock | none
//   AI_API_KEY, AI_MODEL (optional, per-provider default below)
// "mock" is for tests only: deterministic lines, optional AI_MOCK_DELAY_MS / AI_MOCK_MODE=invalid.

const DEFAULT_MODELS = {
  anthropic: "claude-opus-5-5",
  openai: "gpt-4o-mini",
  groq: "llama-3.1-8b-instant",
  gemini: "gemini-2.0-flash"
};

export function providerConfig() {
  const name = (process.env.AI_PROVIDER || "none").toLowerCase();
  const known = name in DEFAULT_MODELS || name === "mock";
  const enabled = known && (name === "mock" || !!process.env.AI_API_KEY);
  return {
    name: enabled ? name : "none",
    model: process.env.AI_MODEL || DEFAULT_MODELS[name],
    timeoutMs: Number(process.env.AI_TIMEOUT_MS) || 4000
  };
}

// JSON schema of the guide's answer (used where the provider supports it)
export const GUIDE_SCHEMA = {
  type: "object",
  properties: {
    lines: { type: "array", items: { type: "string" } },
    mood: { type: "string", enum: ["warm", "uneasy", "cold", "hostile"] }
  },
  required: ["lines", "mood"],
  additionalProperties: false
};

export async function complete({ system, user, signal }) {
  const { name, model } = providerConfig();
  const key = process.env.AI_API_KEY;
  switch (name) {
    case "anthropic": return anthropic({ system, user, model, key, signal });
    case "openai": return openaiCompatible("https://api.openai.com/v1/chat/completions", { system, user, model, key, signal });
    case "groq": return openaiCompatible("https://api.groq.com/openai/v1/chat/completions", { system, user, model, key, signal });
    case "gemini": return gemini({ system, user, model, key, signal });
    case "mock": return mock({ user, signal });
    default: throw new Error("AI disabled");
  }
}

let anthropicClient = null;
async function anthropic({ system, user, model, key, signal }) {
  if (!anthropicClient) {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    anthropicClient = new Anthropic({ apiKey: key, maxRetries: 0 }); // the gateway owns the timeout
  }
  const res = await anthropicClient.beta.messages.create({
    model,
    max_tokens: 2000,
    // Fast, short replies: low effort + a strict JSON schema
    output_config: { effort: "low", format: { type: "json_schema", schema: GUIDE_SCHEMA } },
    // If a request is declined, the API retries it on a fallback model inside the same call
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages: [{ role: "user", content: user }]
  }, { signal });
  if (res.stop_reason === "refusal") throw new Error("refusal");
  return res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}

async function openaiCompatible(url, { system, user, model, key, signal }) {
  const r = await fetch(url, {
    method: "POST", signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model, max_tokens: 400, temperature: 0.8,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }]
    })
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const data = await r.json();
  return data.choices?.[0]?.message?.content || "";
}

async function gemini({ system, user, model, key, signal }) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST", signal,
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 400, temperature: 0.8 }
    })
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const data = await r.json();
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
}

// Test double: echoes the last choice so tests can see lines change with choices.
async function mock({ user, signal }) {
  const delay = Number(process.env.AI_MOCK_DELAY_MS) || 0;
  if (delay) await new Promise((res, rej) => {
    const t = setTimeout(res, delay);
    signal?.addEventListener("abort", () => { clearTimeout(t); rej(new Error("aborted")); });
  });
  if (process.env.AI_MOCK_MODE === "invalid") return "désolé, pas de JSON ici";
  const ctx = JSON.parse(user.slice(user.indexOf("{")));
  const last = ctx.choix_recents.at(-1);
  return JSON.stringify({
    lines: [`[mock] ${ctx.declencheur} salle ${ctx.salle.index}${last ? ` après « ${last.reponse} »` : ""}.`, "<b>Deuxième</b> ligne."],
    mood: ctx.scores.chaos >= 2 ? "cold" : "warm"
  });
}
