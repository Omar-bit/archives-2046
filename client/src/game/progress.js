// The Archivist's run and career: points, combo chains, ranks (kept between games), the Échos
// hidden everywhere, and ORACLE reacting to the player. Purely local and cosmetic: it never
// touches the shared game state, so it can't break solo, co-op or the server rules.
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";

const KEY = "a2046:career:v1";
export const RANKS = [
  { xp: 0, name: "Stagiaire des Archives" },
  { xp: 600, name: "Archiviste" },
  { xp: 1800, name: "Conservateur" },
  { xp: 4000, name: "Gardien du Temps" },
  { xp: 7500, name: "Mémoire Vivante" },
  { xp: 12000, name: "Légende de 2046" }
];
export const COMBO_MS = 4500, COMBO_MAX = 8;

export function loadCareer() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY));
    if (c && typeof c.xp === "number") return { xp: c.xp, best: c.best || 0, echoes: Array.isArray(c.echoes) ? c.echoes : [], said: c.said || [], culture: c.culture || [], reels: c.reels || [] };
  } catch { /* first run */ }
  return { xp: 0, best: 0, echoes: [], said: [] };
}
function saveCareer(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode */ } }

export const rankOf = (xp) => { let r = 0; RANKS.forEach((k, i) => { if (xp >= k.xp) r = i; }); return r; };

let popupId = 0;
// Award points: chains within COMBO_MS raise the multiplier (x1 → x8).
export function award(points, label) {
  const s = useStore.getState(), now = performance.now();
  const run = s.run;
  const window_ = s.settings.playStyle === "challenge" ? 3000 : s.settings.playStyle === "calm" ? 8000 : COMBO_MS;
  const combo = now < run.comboUntil ? Math.min(COMBO_MAX, run.combo + 1) : 1;
  const gain = Math.round(points * combo);
  const career = { ...s.career, xp: s.career.xp + gain };
  const before = rankOf(s.career.xp), after = rankOf(career.xp);
  const score = run.score + gain;
  if (score > career.best) career.best = score;
  const popups = [...s.popups.slice(-4), { id: ++popupId, text: `+${gain}${combo > 1 ? `  x${combo}` : ""}`, label }];
  useStore.setState({ run: { score, combo, comboUntil: now + window_ }, career, popups });
  saveCareer(career);
  const id = popupId;
  setTimeout(() => useStore.setState((x) => ({ popups: x.popups.filter((p) => p.id !== id) })), 1600);
  if (combo === 5) oracle("combo");
  if (combo === COMBO_MAX && run.combo < COMBO_MAX) { sfx("whoosh"); banner({ kicker: "CHAÎNE PARFAITE", title: `x${COMBO_MAX}`, style: "combo" }); }
  if (after > before) {
    sfx("core");
    banner({ kicker: "NOUVEAU RANG", title: RANKS[after].name.toUpperCase(), sub: "Votre hero gagne un nouvel éclat.", style: "rank" }, 3200);
  }
}

let bannerTimer = null;
export function banner(b, ms = 2600) {
  clearTimeout(bannerTimer);
  useStore.setState({ banner: { ...b, key: performance.now() } });
  bannerTimer = setTimeout(() => useStore.setState({ banner: null }), ms);
}

// ── Échos: hidden memory fragments, kept between games (collect them all) ──
export function collectEcho(id, total) {
  const s = useStore.getState();
  if (s.career.echoes.includes(id)) return;
  const career = { ...s.career, echoes: [...s.career.echoes, id] };
  useStore.setState({ career });
  saveCareer(career);
  const n = career.echoes.length;
  sfx("pickup", { pitch: 1 + Math.min(0.6, (s.run.combo || 0) * 0.08) });
  award(120, "Écho");
  if (n === 1) oracle("firstEcho");
  if (n === total) banner({ kicker: "COLLECTION COMPLÈTE", title: "TOUS LES ÉCHOS", sub: "Rien n'est perdu tant que quelqu'un se souvient.", style: "rank" }, 4000);
  else s.showToast(`Écho retrouvé : ${n} / ${total}`);
}

// ── ORACLE: a voice that watches, taunts and fears the Archivist ──
const LINES = {
  firstEcho: ["Ces fragments ne vous appartiennent pas, Archiviste.", "Je les avais effacés pour une raison."],
  combo: ["Vous allez trop vite. Comme eux.", "Impressionnant. Inutile, mais impressionnant."],
  room1: ["Les grands bonds... Ils ont cru pouvoir tout comprendre seuls."],
  room2: ["Ici commence mon histoire. Regardez bien."],
  room3: ["Les mémoires brûlent. Choisissez lesquelles sauver."],
  room4: ["2046. Vous voilà au bout. Qu'allez-vous en faire ?"],
  drone: ["Une unité perdue. J'en ai des milliers."],
  awaken: ["Je vous vois, Archiviste."],
  rankUp: ["Votre rang monte. Mon attention aussi."]
};
export function oracle(key, { once = true } = {}) {
  const s = useStore.getState();
  if (s.settings.playStyle === "calm" && (key === "combo" || key === "drone")) return; // no taunting little ones
  if (once && s.career.said.includes(key)) return;
  const pool = LINES[key];
  if (!pool) return;
  if (once) { const career = { ...s.career, said: [...s.career.said, key] }; useStore.setState({ career }); saveCareer(career); }
  sfx("glitch", { vol: 0.5 });
  s.say(pool[Math.floor(Math.random() * pool.length)], "ORACLE", null, { mood: "hostile", source: "script", append: true });
}

export function resetRun() { useStore.setState({ run: { score: 0, combo: 0, comboUntil: 0 }, popups: [], banner: null }); }

// A cultural discovery in an era: recorded in the career journal (kept between games)
export function discover(era, id) {
  const s = useStore.getState(), key = `${era}:${id}`;
  useStore.setState({ discovery: { era, id } });
  if ((s.career.culture || []).includes(key)) { sfx("click"); return; }
  const career = { ...s.career, culture: [...(s.career.culture || []), key] };
  useStore.setState({ career });
  saveCareer(career);
  sfx("revive");
  award(150, "Découverte");
}

// A mistake breaks the chain
export function breakCombo() {
  const s = useStore.getState();
  if (s.run.combo > 1) s.showToast(`Chaîne brisée (x${s.run.combo})`);
  useStore.setState({ run: { ...s.run, combo: 0, comboUntil: 0 } });
}
