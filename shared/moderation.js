// Message wall moderation, shared so the client can explain a refusal before sending.
// The server always re-checks. Small FR/EN list + normalisation against l33t and accents.
export const WALL_MIN = 3, WALL_MAX = 140, NAME_MAX = 16;

const BAD = [
  // FR
  "connard", "connasse", "conasse", "salope", "salaud", "encule", "enculer", "pute", "putain", "pd", "pede",
  "tapette", "batard", "nique", "niquer", "ntm", "fdp", "ta mere", "merde", "chier", "couille", "bite", "chatte",
  "negre", "bougnoule", "youpin", "suicide toi", "creve",
  // EN
  "fuck", "fucker", "fucking", "shit", "bitch", "asshole", "cunt", "dick", "cock", "pussy", "whore", "slut",
  "nigger", "nigga", "faggot", "fag", "retard", "kill yourself", "kys", "rape", "nazi", "hitler"
];

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i", "€": "e" };

export function normalize(text) {
  return String(text)
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[013457@$!€]/g, (c) => LEET[c])
    .replace(/[^a-z\s]/g, " ")
    .replace(/(.)\1{2,}/g, "$1$1") // "fuuuuck" → "fuuck"
    .replace(/\s+/g, " ")
    .trim();
}

const dedup = (s) => s.replace(/(.)\1+/g, "$1"); // "fuuck" → "fuck"
const joinLetters = (s) => s.replace(/\b(?:[a-z] ){2,}[a-z]\b/g, (m) => m.replace(/ /g, "")); // "f u c k" → "fuck"

function scan(text) {
  const n = " " + joinLetters(normalize(text)) + " ";
  const squashed = dedup(n.replace(/ /g, ""));
  return BAD.some((w) => {
    if (n.includes(" " + w + " ") || dedup(n).includes(" " + dedup(w) + " ")) return true;
    return w.length >= 5 && !w.includes(" ") && squashed.includes(dedup(w));
  });
}

// "1" can stand for i or l: check both readings
const hasBadWord = (text) => [text, String(text).replace(/1/g, "l")].some(scan);

// → { ok: true, text } (cleaned) or { ok: false, error } (French, for the player)
export function checkMessage(raw) {
  if (typeof raw !== "string") return { ok: false, error: "Message invalide." };
  const text = raw.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim();
  if (text.length < WALL_MIN) return { ok: false, error: `Votre message doit faire au moins ${WALL_MIN} caractères.` };
  if (text.length > WALL_MAX) return { ok: false, error: `Votre message doit faire au plus ${WALL_MAX} caractères.` };
  if (/(https?:\/\/|www\.|\.(com|fr|net|org|io)\b)/i.test(text)) return { ok: false, error: "Pas de liens sur le mur, merci." };
  if (hasBadWord(text)) return { ok: false, error: "Ce message ne respecte pas le mur : reformulez-le avec bienveillance." };
  return { ok: true, text };
}

export function cleanName(raw) {
  const name = String(raw || "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, NAME_MAX);
  return name && !hasBadWord(name) ? name : "Anonyme";
}
