// Lip-sync without audio analysis: the mouth follows the text being spoken.
// Vowels open it (a > o > e > i/u), m/b/p close it, spaces and punctuation rest it.
// With the browser's speech engine, word-boundary events keep the mouth on the right word;
// without a voice, a reading-speed clock drives it. The subtitle reveal uses the same clock,
// so lips, words on screen and voice stay together.
import { npcIdOf } from "../ui/npcId.js";

export const lip = { id: null, text: "", start: 0, cps: 14, charIdx: 0, boundaryAt: 0, voiced: false, done: true, onEnd: null };

const OPEN = { a: 1, à: 1, â: 1, o: 0.75, ô: 0.75, e: 0.55, é: 0.6, è: 0.65, ê: 0.65, i: 0.35, î: 0.35, u: 0.3, û: 0.3, y: 0.35, ou: 0.5 };
const CLOSED = new Set(["m", "b", "p"]);
function openness(ch) {
  ch = ch.toLowerCase();
  if (OPEN[ch] != null) return OPEN[ch];
  if (CLOSED.has(ch)) return 0;
  if (/[a-zœæ]/i.test(ch)) return 0.25; // other consonants: slightly open
  return 0.05; // space, punctuation
}

// Position in the text right now (fractional character index)
export function lipPos(now = performance.now()) {
  if (lip.done) return lip.text.length;
  if (lip.voiced) {
    // between two boundary events, advance at reading speed but never past the next word
    const next = lip.text.indexOf(" ", lip.charIdx + 1);
    const cap = next < 0 ? lip.text.length : next;
    return Math.min(cap, lip.charIdx + ((now - lip.boundaryAt) / 1000) * lip.cps);
  }
  return Math.min(lip.text.length, ((now - lip.start) / 1000) * lip.cps);
}

// Mouth target 0..1 for the speaker `id` (0 when someone else talks or when silent)
export function lipLevel(id, now = performance.now()) {
  if (lip.done || lip.id !== id) return 0;
  const p = lipPos(now);
  if (!lip.voiced && p >= lip.text.length) { finish(); return 0; }
  const i = Math.floor(p), f = p - i;
  const a = openness(lip.text[i] || " "), b = openness(lip.text[i + 1] || " ");
  // syllable flutter so long vowels do not freeze the mouth
  return Math.max(0, (a + (b - a) * f) * (0.82 + Math.sin(now / 55) * 0.18));
}

function finish() {
  if (lip.done) return;
  lip.done = true;
  const cb = lip.onEnd; lip.onEnd = null; cb?.();
}

export function stopSpeaking() {
  if (lip.voiced && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  lip.onEnd = null; lip.done = true;
}

// ── Voices: as human as the player's system allows ────────────────────────────
// Neural voices ("Natural" / "Online" in Edge, "Google" in Chrome) sound far less robotic than the
// old offline ones, so they are ranked first; each character gets its own voice when there are
// several, and Tunisian characters say their Arabic words with a Tunisian Arabic voice if any.
const FEMALE = /denise|eloise|vivienne|ariane|brigitte|celeste|coralie|jacqueline|josephine|yvette|julie|hortense|am[ée]lie|marie|audrey|sylvie|charline|sylvie|reem|amany|zariyah|female|femme/i;
const MALE = /henri|remy|alain|claude|jerome|maurice|yves|paul|thomas|nicolas|antoine|gerard|fabrice|hedi|hamed|shakir|male|homme/i;
const rank = (v) => (/natural|neural/i.test(v.name) ? 4 : /online/i.test(v.name) ? 3 : /google/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function voicesFor(lang) {
  if (typeof speechSynthesis === "undefined") return [];
  return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang)).sort((a, b) => rank(b) - rank(a));
}
export const hasNaturalVoice = () => voicesFor("fr").some((v) => rank(v) >= 2);

function pickVoice(id, female, lang = "fr") {
  let all = voicesFor(lang);
  if (lang === "ar") { const tn = all.filter((v) => /tn/i.test(v.lang)); if (tn.length) all = tn; }
  if (!all.length) return null;
  const best = rank(all[0]);
  const top = all.filter((v) => rank(v) >= best - 1);
  const gendered = top.filter((v) => (female ? FEMALE : MALE).test(v.name));
  const pool = gendered.length ? gendered : top;
  return pool[hash(id) % pool.length];
}

// Tunisian words, spoken with an Arabic voice when one exists
const DARJA = /\b(ahla bik|ahla w sahla|ahla|marhba bik|marhba|saha|yezzi|barcha|inchallah|hamdoullah|el hamdoulillah|habibi|yalla|chbik|aslema|bislema|y[ae] khouya|ya okhti|3aychek|aychek|mabrouk|bechfé|bnin)\b/gi;
// the Arabic voice reads Arabic script far better than Latin transliteration
const AR = { "ahla bik": "أهلا بيك", "ahla w sahla": "أهلا و سهلا", ahla: "أهلا", "marhba bik": "مرحبا بيك", marhba: "مرحبا", saha: "صحّة", yezzi: "يزّي", barcha: "برشا", inchallah: "إن شاء الله", hamdoullah: "الحمد لله", "el hamdoulillah": "الحمد لله", habibi: "حبيبي", yalla: "يلّا", chbik: "شبيك", aslema: "عسلامة", bislema: "بالسلامة", "ya khouya": "يا خويا", "ye khouya": "يا خويا", "ya okhti": "يا أختي", "3aychek": "عيشك", aychek: "عيشك", mabrouk: "مبروك", "bechfé": "بالشفا", bnin: "بنين" };
const TUNISIAN = new Set(["amine", "coach_sana", "sana", "am_hedi", "hedi", "leila_haddad", "lina"]);

// Split into sentences (natural pauses and intonation), and Darja words for Tunisian speakers
function chunks(text, id) {
  const out = [];
  const re = /[^.!?…]+[.!?…]*\s*/g;
  let m;
  while ((m = re.exec(text))) {
    const sentence = m[0], base = m.index;
    if (!TUNISIAN.has(id)) { out.push({ text: sentence, at: base, lang: "fr" }); continue; }
    let last = 0, d;
    DARJA.lastIndex = 0;
    while ((d = DARJA.exec(sentence))) {
      if (d.index > last) out.push({ text: sentence.slice(last, d.index), at: base + last, lang: "fr" });
      out.push({ text: d[0], at: base + d.index, lang: "ar" });
      last = d.index + d[0].length;
    }
    if (last < sentence.length) out.push({ text: sentence.slice(last), at: base + last, lang: "fr" });
  }
  // punctuation-only fragments join the previous chunk
  const merged = [];
  for (const c of out) {
    if (!/[\p{L}\d]/u.test(c.text) && merged.length) merged[merged.length - 1].text += c.text;
    else if (c.text.trim()) merged.push(c);
  }
  return merged;
}

// Speak `text` as character `name`. voice: use the speech engine (else silent lips + subtitles).
export function speak(name, text, { voice = true, female = false, pitch, rate = 1, onEnd } = {}) {
  stopSpeaking();
  const id = npcIdOf(name.split(",")[0]);
  Object.assign(lip, { id, text, start: performance.now(), cps: 14 * rate, charIdx: 0, boundaryAt: performance.now(), voiced: false, done: false, onEnd });
  if (!voice || typeof speechSynthesis === "undefined") return;
  const frVoice = pickVoice(id, female, "fr"), arVoice = pickVoice(id, female, "ar");
  const natural = frVoice && rank(frVoice) >= 2;
  // older robotic voices sound better a little slower and lower; neural ones keep their own prosody
  const basePitch = pitch ?? (natural ? 1 : female ? 1.08 : 0.9) + ((hash(id) % 7) - 3) * 0.015;
  const baseRate = rate * (natural ? 1 : 0.94) * (1 + ((hash(id) >> 3) % 5 - 2) * 0.02);
  const parts = chunks(text, id);
  parts.forEach((c, i) => {
    const ar = c.lang === "ar" && arVoice;
    const word = c.text.toLowerCase().replace(/[^\p{L}\d ]/gu, "").trim();
    const u = new SpeechSynthesisUtterance(ar && AR[word] ? `${AR[word]}${c.text.replace(/^[^!?.…]*/, "")}` : c.text);
    u.voice = ar ? arVoice : frVoice;
    u.lang = ar ? arVoice.lang : frVoice?.lang || "fr-FR";
    // a touch of intonation: questions rise, exclamations lift, the last sentence settles
    const q = /\?\s*$/.test(c.text), ex = /!\s*$/.test(c.text);
    u.pitch = Math.max(0.5, Math.min(1.6, basePitch + (q ? 0.06 : ex ? 0.04 : i === parts.length - 1 ? -0.03 : 0)));
    u.rate = baseRate * (ex ? 1.04 : 1);
    u.onstart = () => { lip.voiced = true; lip.charIdx = c.at; lip.boundaryAt = performance.now(); };
    if (!ar) u.onboundary = (e) => { lip.charIdx = c.at + e.charIndex; lip.boundaryAt = performance.now(); };
    if (i === parts.length - 1) u.onend = u.onerror = () => { if (lip.text === text) finish(); };
    speechSynthesis.speak(u);
  });
  // engines without boundary events: fall back to the reading clock
  setTimeout(() => { if (lip.text === text && !lip.voiced) lip.start = performance.now(); }, 900);
}

// Silent lip-sync for captioned lines (the store reads them aloud separately when asked)
export function lipCaption(speaker, text, rate = 1) {
  if (!speaker || /^(Guide|ORACLE|Votre|Épilogue)/.test(speaker)) return;
  speak(speaker, text, { voice: false, rate: rate * 1.05 });
}
