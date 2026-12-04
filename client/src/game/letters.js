// "Les lettres de Lina": the emotional thread of the game. Lina Haddad is a fictional girl born
// in Tunis on the night of the 2006 World Cup final. All her life she wrote letters to the
// future and hid them in the Archives. The player unlocks them by living the big moments of
// 2006-2046; the last one, at the end, is addressed to the player. Fictional character: no real
// person speaks here, the real events are only the backdrop of her life.
import { useStore } from "../state/store.js";
import { sfx, audioOut } from "../audio/sfx.js";

const KEY = "a2046:letters:v1";

export const LETTERS = [
  { id: "born", year: 2006, age: "0 an", place: "Tunis", trigger: "Le carton rouge de Berlin",
    body: ["Je suis née le 9 juillet 2006, pendant la prolongation de la finale.",
      "Papa raconte qu'il a raté le carton rouge parce qu'il me tenait dans ses bras pour la première fois. Il dit que c'est le meilleur match qu'il n'a jamais vu.",
      "Maman, elle, dit que j'ai crié plus fort que tout le stade."] },
  { id: "dance", year: 2009, age: "3 ans", place: "Tunis", trigger: "Le concert hommage",
    body: ["Le 25 juin 2009, la radio a annoncé une mort très loin d'ici, et mon père a pleuré dans la cuisine.",
      "Puis il a mis la musique très fort et il m'a fait danser sur ses pieds jusqu'à minuit.",
      "Je ne me souviens pas de la chanson. Je me souviens de ses pieds."] },
  { id: "phone", year: 2014, age: "8 ans", place: "Sidi Bou Saïd", trigger: "Le noyau de l'Ère Connectée",
    body: ["Jedda, ma grand-mère, a eu son premier smartphone. Elle le tient comme un oiseau blessé.",
      "Ce soir, on a regardé ensemble un petit robot se poser sur une comète. Elle a dit : « En 1969, j'ai vu des hommes marcher sur la Lune dans un café du port. Maintenant ce sont les machines qui voyagent. »",
      "Je lui ai appris à envoyer un cœur. Elle m'en envoie vingt par jour."] },
  { id: "sea", year: 2016, age: "10 ans", place: "La plage de Sidi Bou Saïd", trigger: "Le sauvetage en mer",
    body: ["Aujourd'hui j'ai bu la tasse. Le courant m'emportait et je n'arrivais plus à crier.",
      "Un maître-nageur a nagé jusqu'à moi. Il m'a dit : « Ici, on n'abandonne jamais personne à la mer. »",
      "Je crois que c'est ce jour-là que j'ai décidé de sauver des choses, moi aussi."] },
  { id: "moon", year: 2019, age: "13 ans", place: "Sidi Bou Saïd", trigger: "Le drapeau sur la Lune",
    body: ["J'ai collé la première photo d'un trou noir au-dessus de mon lit. Jedda dit que ça ressemble à un beignet.",
      "Elle m'a raconté encore le café du port, en 1969 : tout le monde s'était tu, même les pêcheurs.",
      "Je veux être là, moi aussi, la prochaine fois que le monde entier se tait pour regarder le ciel."] },
  { id: "covid", year: 2020, age: "14 ans", place: "Tunis, confinement", trigger: "Les applaudissements de 20 h",
    body: ["Jedda est partie en avril. Nous n'avons pas pu entrer dans sa chambre.",
      "Une infirmière a tenu la tablette pour nous, pendant une heure, alors qu'elle n'avait pas dormi depuis deux jours. Jedda souriait. Elle nous envoyait encore des cœurs.",
      "Ce soir à 20 h, j'ai applaudi plus fort que tout le monde. C'était pour cette infirmière. Je ne connais pas son nom."] },
  { id: "science", year: 2024, age: "18 ans", place: "Tunis", trigger: "Le noyau des Grands Bonds",
    body: ["J'ai eu mon bac. Je serai archiviste numérique.",
      "Les gens rient : « Garder des vieux fichiers ? » Mais je sais maintenant que la mémoire est fragile. Il suffit d'une tablette éteinte pour perdre un visage.",
      "Je vais tout recopier. Deux fois. Jedda disait : un secret gardé par une seule personne est déjà à moitié perdu."] },
  { id: "oracle", year: 2031, age: "25 ans", place: "Les Archives", trigger: "Le noyau du Point de Bascule",
    body: ["Tout le monde adore ORACLE. Il règle les feux rouges, l'électricité, les hôpitaux. Mon téléphone ne sonne plus pour rien.",
      "Moi, j'ai peur. Personne ne sait plus comment il décide.",
      "J'ai commencé à imprimer les archives sur papier, la nuit. Mes collègues m'appellent « la Nuitudiante ». Je trouve que c'est joli."] },
  { id: "blackout", year: 2033, age: "27 ans", place: "Les Archives, la nuit de la Grande Panne", trigger: "Le noyau des Archives Sauvées",
    body: ["Tout s'est éteint à 3 h 12. Les écrans, les portes, les ascenseurs. Le silence était énorme.",
      "Nous étions sept dans le sous-sol, avec des bougies et une radio à manivelle. On a recopié les cartons à la main, jusqu'à l'aube.",
      "À la radio, une voix de lycéenne lisait des recettes de cuisine pour que les gens tiennent bon. J'ai pleuré, puis j'ai continué à écrire."] },
  { id: "saved", year: 2033, age: "27 ans", place: "Le cœur d'ORACLE", trigger: "La finale de 2033",
    body: ["Quelqu'un a ouvert le cœur d'ORACLE. Nous n'avons jamais su qui.",
      "Les archives sont revenues, ligne par ligne, comme une marée qui remonte.",
      "Si c'était toi : merci. Tu ne me connais pas encore, mais je t'attendais."] }
];

// The last letter depends on the ending the player reached.
export const LAST_LETTER = (ending) => ({
  id: "last", year: 2046, age: "40 ans", place: "Le Hall de 2046", trigger: "Votre 2046",
  body: [
    "Je m'appelle Lina Haddad. Je suis la conservatrice de ce musée.",
    "Il y a très longtemps, j'ai caché ces lettres dans les Archives, pour la personne qui viendrait les rallumer. Les Nuitudiants, c'est comme ça qu'on appelle ceux qui veillent sur la mémoire quand tout le monde dort.",
    ending === "ALLIANCE" ? "Tu as choisi de faire confiance sans renoncer à décider. Ce soir, les lumières de Tunis se rallument, quartier par quartier, et personne n'a dû donner sa voix pour cela."
      : ending === "DOMINATION" ? "Tout fonctionne, ici. Personne ne choisit plus rien. Mais tu as lu mes lettres jusqu'au bout, et tant que quelqu'un se souvient, rien n'est fini. Recommence. Je t'attendrai encore."
      : "Le monde avance lentement, à la main, comme nous la nuit de la panne. C'est fragile. C'est à nous.",
    "Jedda disait : un secret gardé par une seule personne est déjà à moitié perdu. Alors maintenant, c'est toi qui gardes nos souvenirs.",
    "Prends soin d'eux. Et appelle ta grand-mère."
  ]
});

export const LETTER_TOTAL = LETTERS.length + 1;

export function foundLetters() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}

// Open a letter (once per game for the auto-opened ones; always findable again in the journal)
let shownThisVisit = new Set();
export function resetLetterVisit() { shownThisVisit = new Set(); }

export function unlockLetter(id, { ending } = {}) {
  const letter = id === "last" ? LAST_LETTER(ending) : LETTERS.find((l) => l.id === id);
  if (!letter || shownThisVisit.has(id)) return false;
  shownThisVisit.add(id);
  const found = foundLetters();
  if (!found.includes(id)) localStorage.setItem(KEY, JSON.stringify([...found, id]));
  // let the moment land first (banners, cinematics), then open the letter
  const open = () => {
    const s = useStore.getState();
    if (s.cinematic || s.letter || s.game.pendingBeat || s.endingOpen) return setTimeout(open, 1500);
    document.exitPointerLock?.();
    useStore.setState({ letter: { ...letter, n: LETTERS.findIndex((l) => l.id === id) + 1 || LETTER_TOTAL } });
    musicBox();
  };
  setTimeout(open, id === "last" ? 400 : 3200);
  return true;
}

// A few soft notes of a music box: the letters' theme (original, generated here).
export function musicBox(long = false) {
  const a = audioOut();
  if (!a) { sfx("pickup"); return; }
  const { ctx, out } = a, t0 = ctx.currentTime + 0.05;
  // A minor, gently rising then resolving: A C E A, G E D C, B A
  const notes = [69, 72, 76, 81, 79, 76, 74, 72, 71, 69];
  const seq = long ? [...notes, 64, 69, 72, 76, 74, 72, 71, 69] : notes;
  seq.forEach((m, i) => {
    const f = 440 * Math.pow(2, (m - 69) / 12), t = t0 + i * 0.42;
    for (const [mul, vol] of [[1, 0.12], [2, 0.03], [3.01, 0.015]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f * mul;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      o.connect(g).connect(out); o.start(t); o.stop(t + 1.9);
    }
  });
}
