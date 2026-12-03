// Cinematics: scripted camera moves with letterbox title cards (intro, core restored,
// the 2033 collapse, the ending, portal jumps). The Director (in the Canvas) flies the camera;
// the HUD overlay shows the cards. Skippable (Échap / Entrée / bouton), shortened and static
// with reduced motion. Gameplay input is frozen while one plays.
import * as THREE from "three";
import { roomCenterZ, ROOM_COUNT } from "@shared/game.js";
import { MUSEUM, ENDINGS } from "@shared/museum.js";
import { EXPEDITIONS, expeditionOrigin } from "@shared/expeditions.js";
import { ERA_CULTURE } from "../game/eraCulture.js";
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { tremor } from "./Physics.jsx";

export const camFx = { shake: 0, fovKick: 0 }; // shared camera juice (hits, explosions)

// active: { shots: [{ t, pos, look, fov? }], dur, t, cues: [{ at, fn, done }], onEnd }
export const cine = { active: null };

const v = (x, y, z) => new THREE.Vector3(x, y, z);

function cards(list) { return list.map(([at, text, style = "line"]) => ({ at, text, style })); }

const DEFS = {
  intro() {
    return {
      dur: 13,
      shots: [
        { t: 0, pos: v(0, 10, 21), look: v(0, 3, 8), fov: 60 },
        { t: 4, pos: v(-9, 6.5, 15), look: v(0, 3.4, 9), fov: 58 },
        { t: 8, pos: v(6, 3.2, 6), look: v(0, 2, -6), fov: 62 },
        { t: 13, pos: v(0.85, 2.35, 20.3), look: v(0.5, 1.8, 8), fov: 70 }
      ],
      cards: cards([[0.6, "2046", "kicker"], [2.2, "Le futur a oublié son passé."], [5.6, "Une IA, ORACLE, efface les mémoires de l'Humanité."], [8.6, "Vous êtes l'Archiviste.", "hero"], [10.4, "LES ARCHIVES DE 2046", "title"]]),
      cues: [[0, () => sfx("whoosh")], [8.6, () => sfx("hit")], [10.4, () => sfx("impact")]]
    };
  },
  restore({ room }) {
    const z = roomCenterZ(room), shots = [];
    for (let k = 0; k <= 6; k++) {
      const a = 0.4 + (k / 6) * 2.4;
      shots.push({ t: (k / 6) * 5, pos: v(Math.sin(a) * (5 - k * 0.3), 2.2 + k * 0.15, z + Math.cos(a) * (5 - k * 0.3)), look: v(0, 1.6, z), fov: 55 });
    }
    return {
      dur: 5, shots,
      cards: cards([[1, MUSEUM.rooms[room].era, "kicker"], [1.3, "MÉMOIRE RESTAURÉE", "title"], [2.6, MUSEUM.rooms[room].name]]),
      cues: [[0, () => sfx("core")], [1.3, () => { camFx.shake = 0.4; }]]
    };
  },
  collapse() {
    const z = roomCenterZ(2);
    return {
      dur: 8.5,
      shots: [
        { t: 0, pos: v(0, 1.8, z + 9), look: v(0, 2, z), fov: 65 },
        { t: 3, pos: v(0, 1.2, z + 4), look: v(0, 4.5, z), fov: 50 },
        { t: 6, pos: v(-3, 2.5, z + 2.5), look: v(0, 4.5, z), fov: 40 },
        { t: 8.5, pos: v(0, 3, z + 7), look: v(0, 2, z - 6), fov: 70 }
      ],
      cards: cards([[0.5, "ALERTE", "kicker"], [1.2, "2033", "title danger"], [3.6, "ORACLE prend le contrôle.", "danger"], [6, "Sauvez ce qui peut encore l'être.", "danger"]]),
      cues: [[0, () => { sfx("alarm"); camFx.shake = 1; tremor(5); }], [1.2, () => { sfx("impact"); camFx.shake = 1.4; }], [3.6, () => { sfx("glitch"); tremor(8); }], [6, () => sfx("glitch")]]
    };
  },
  ending({ ending }) {
    const z = roomCenterZ(ROOM_COUNT - 1), e = ENDINGS[ending], shots = [];
    for (let k = 0; k <= 6; k++) {
      const a = -0.6 + (k / 6) * 1.8;
      shots.push({ t: (k / 6) * 9, pos: v(Math.sin(a) * 7, 1.5 + k * 0.4, z + Math.cos(a) * 7), look: v(0, 2.6, z), fov: 55 });
    }
    return {
      dur: 9, shots,
      cards: cards([[1, "2046", "kicker"], [1.8, e?.title?.toUpperCase() || "", "title"], [4.5, e?.summary || ""]]),
      cues: [[0, () => sfx("whoosh")], [1.8, () => sfx("impact")]]
    };
  },
  // Arriving in an era: a crane shot down the street, the spirit of the time in titles
  arrival({ era }) {
    const e = EXPEDITIONS[era], [ox, oz] = expeditionOrigin(era), w = (x, y, z) => v(ox + x, y, oz + z);
    return {
      dur: 10,
      shots: [
        { t: 0, pos: w(0, 24, -40), look: w(0, 2, 0), fov: 50 },
        { t: 3.5, pos: w(-16, 9, -6), look: w(0, 2, 6), fov: 55 },
        { t: 7, pos: w(10, 4, 18), look: w(0, 1.6, 10), fov: 60 },
        { t: 10, pos: w(0.85, 2.35, 26.3), look: w(0.5, 1.8, 14), fov: 70 }
      ],
      cards: cards([[0.5, `${e.year}  |  ${e.location}`, "kicker"], [1.2, e.title.toUpperCase(), "title"], [4, ERA_CULTURE[era].zeitgeist], [7.2, "Explorez. Écoutez les passants. Découvrez l'époque.", "line"]]),
      cues: [[0, () => sfx("whoosh")], [1.2, () => sfx("impact", { vol: 0.5 })]]
    };
  },
  // The Tunisian stopover: from the open sea, over the beach, up to the white-and-blue village
  tunisia() {
    const w = (x, y, z) => v(x, y, 400 + z);
    return {
      dur: 10,
      shots: [
        { t: 0, pos: w(10, 14, 70), look: w(0, 3, 0), fov: 50 },
        { t: 3.5, pos: w(-18, 5, 20), look: w(-26, 2, 10), fov: 55 },
        { t: 7, pos: w(8, 6, 4), look: w(0, 3, -20), fov: 58 },
        { t: 10, pos: w(0, 2.9, -2.5), look: w(0, 1.5, 8), fov: 70 }
      ],
      cards: cards([[0.5, "ESCALE EN MÉDITERRANÉE", "kicker"], [1.2, "SIDI BOU SAÏD", "title"], [4, "Ahla w sahla ! Le village blanc et bleu, la plage, la mer."], [7.2, "Ici, pas de quiz : nagez, sauvez, plongez, cueillez le jasmin.", "line"]]),
      cues: [[0, () => sfx("whoosh")], [1.2, () => sfx("impact", { vol: 0.5 })]]
    };
  },
  // 2033, L'Effacement: down from ORACLE's eye to the dissolving towers
  finale() {
    const w = (x, y, z) => v(1500 + x, y, 400 + z);
    return {
      dur: 9,
      shots: [
        { t: 0, pos: w(0, 26, 10), look: w(0, 17, 0), fov: 45 },
        { t: 4, pos: w(-22, 6, 18), look: w(0, 8, 0), fov: 55 },
        { t: 9, pos: w(0, 2.9, 32.5), look: w(0, 3, 10), fov: 70 }
      ],
      cards: cards([[0.5, "SAUVER LE MONDE", "kicker"], [1.2, "2033 : L'EFFACEMENT", "title danger"], [4, "ORACLE a décidé que l'humanité serait plus calme sans mémoire."], [6.6, "Copiez les archives sur les cinq relais. Sautez les vagues rouges.", "line"]]),
      cues: [[0, () => sfx("glitch")], [1.2, () => { sfx("alarm", { vol: 0.4 }); camFx.shake = 0.4; }]]
    };
  },
  // The Grande Frise: along the avenue of years
  timeline() {
    const w = (x, y, z) => v(900 + x, y, 400 + z);
    return {
      dur: 9,
      shots: [
        { t: 0, pos: w(0, 30, -80), look: w(0, 0, 20), fov: 50 },
        { t: 4, pos: w(-8, 6, 20), look: w(0, 2, 60), fov: 55 },
        { t: 9, pos: w(0, 2.9, 69.5), look: w(0, 1.8, 50), fov: 70 }
      ],
      cards: cards([[0.5, "LES ARCHIVES", "kicker"], [1.2, "2006 - 2026", "title"], [4, "Vingt ans de science, d'innovations, de politique et de solidarité."], [6.6, "Avancez dans le temps. E aux piliers. Vivez 2019 et 2020.", "line"]]),
      cues: [[0, () => sfx("whoosh")]]
    };
  },
  // Tribute concert: the arena lights up
  concert() {
    const w = (x, y, z) => v(1200 + x, y, 400 + z);
    return {
      dur: 7,
      shots: [
        { t: 0, pos: w(0, 14, 30), look: w(0, 4, -18), fov: 55 },
        { t: 3.5, pos: w(-10, 4, 0), look: w(0, 5, -18), fov: 60 },
        { t: 7, pos: w(0, 2.9, 29.5), look: w(0, 2.5, 10), fov: 70 }
      ],
      cards: cards([[0.5, "JUILLET 2009  |  CONCERT HOMMAGE (IMAGINÉ)", "kicker"], [1.2, "LE ROI DE LA POP", "title"], [3.8, "Musique originale. Dansez en rythme sur la piste avec les flèches."]]),
      cues: [[0, () => sfx("impact", { vol: 0.5 })]]
    };
  },
  // Apollo 11: from lunar orbit with the Earth behind, down to Eagle on the dust
  moon() {
    const w = (x, y, z) => v(600 + x, y, 400 + z);
    return {
      dur: 10,
      shots: [
        { t: 0, pos: w(-30, 45, 60), look: w(40, 55, -110), fov: 45 },
        { t: 3.5, pos: w(-14, 12, 14), look: w(0, 2, -8), fov: 50 },
        { t: 7, pos: w(6, 3, -1), look: w(0, 2.5, -8), fov: 58 },
        { t: 10, pos: w(0, 2.9, 5.5), look: w(0, 1.8, -6), fov: 70 }
      ],
      cards: cards([[0.5, "20 JUILLET 1969", "kicker"], [1.2, "APOLLO 11", "title"], [4, "« Houston, ici la base de la Tranquillité. L'Aigle s'est posé. »"], [7.2, "Gravité six fois plus faible : sautez ! Suivez l'objectif en haut.", "line"]]),
      cues: [[0, () => sfx("whoosh")], [4, () => sfx("impact", { vol: 0.4 })]]
    };
  },
  // Berlin 2006: over the stadium roof, down into the bowl, onto the pitch
  berlin() {
    const w = (x, y, z) => v(300 + x, y, 400 + z);
    return {
      dur: 9,
      shots: [
        { t: 0, pos: w(0, 40, 80), look: w(0, 0, 0), fov: 50 },
        { t: 3.5, pos: w(-30, 14, 20), look: w(0, 1, 0), fov: 55 },
        { t: 6.5, pos: w(8, 4, -10), look: w(0, 1.5, 0), fov: 60 },
        { t: 9, pos: w(0, 2.9, 41.5), look: w(0, 1.5, 30), fov: 70 }
      ],
      cards: cards([[0.5, "9 JUILLET 2006  |  BERLIN", "kicker"], [1.2, "FINALE DE LA COUPE DU MONDE", "title"], [4, "Italie - France à l'Olympiastadion. 69 000 spectateurs, des centaines de millions devant leur écran."], [6.8, "Revivez la 110e minute, puis tirez les penalties.", "line"]]),
      cues: [[0, () => sfx("whoosh")], [1.2, () => sfx("impact", { vol: 0.6 })]]
    };
  },
  // ORACLE notices the Archivist: back to the atrium, its eye opens
  awaken() {
    return {
      dur: 7,
      shots: [
        { t: 0, pos: v(0, 2, 18), look: v(0, 5, 0), fov: 65 },
        { t: 3, pos: v(0, 6.5, 7), look: v(0, 9.2, 0), fov: 50 },
        { t: 5.5, pos: v(0, 9.1, 3.2), look: v(0, 9.4, 0), fov: 32 },
        { t: 7, pos: v(0, 9.3, 2.4), look: v(0, 9.4, 0), fov: 26 }
      ],
      cards: cards([[0.8, "QUELQUE CHOSE S'EST RÉVEILLÉ", "kicker"], [3.2, "ORACLE", "title danger"], [4.8, "« Vous fouillez dans ce que j'ai effacé. »", "danger"]]),
      cues: [[0, () => sfx("glitch")], [3.2, () => { sfx("alarm", { vol: 0.5 }); camFx.shake = 0.6; tremor(3); }], [4.8, () => sfx("glitch")]],
      eye: true
    };
  },
  portal({ era, from, look, card }) {
    const e = EXPEDITIONS[era], to = look.clone();
    return {
      dur: 2.4,
      shots: [
        { t: 0, pos: from.clone(), look: to, fov: 70 },
        { t: 1.6, pos: to.clone().add(v(0, 0, 1.2)), look: to.clone().add(v(0, 0, -3)), fov: 110 },
        { t: 2.4, pos: to.clone().add(v(0, 0, 0.2)), look: to.clone().add(v(0, 0, -3)), fov: 120 }
      ],
      cards: cards(card ? [[0.5, card[0], "kicker"], [0.8, card[1], "title"]] : [[0.5, e.year, "kicker"], [0.8, e.title, "title"]]),
      cues: [[0, () => sfx("portal")]],
      flash: 1.5
    };
  }
};

export function playCinematic(id, params = {}, onEnd = null) {
  const def = DEFS[id]?.(params);
  if (!def) { onEnd?.(); return; }
  const reduced = useStore.getState().settings.reducedMotion;
  if (reduced) { // no camera flight: hold the final framing, shorter
    const last = def.shots[def.shots.length - 1];
    def.shots = [{ ...last, t: 0 }, { ...last, t: def.dur }];
  }
  cine.active = {
    id, t: 0, start: performance.now(), dur: def.dur, shots: def.shots, onEnd,
    cues: (def.cues || []).map(([at, fn]) => ({ at, fn, done: false }))
  };
  useStore.setState({ cinematic: { id, cards: def.cards, dur: def.dur, start: performance.now(), flash: def.flash ?? null } });
}

export function endCinematic() {
  const a = cine.active;
  if (!a) return;
  cine.active = null;
  for (const c of a.cues) if (!c.done && c.at < 0.5) c.fn(); // never skip a story trigger
  useStore.setState({ cinematic: null });
  a.onEnd?.();
}

// Camera at time t: smooth (Catmull-Rom) through the keyframes
const P = new THREE.Vector3(), L = new THREE.Vector3();
export function sampleShot(shots, t) {
  let i = 0;
  while (i < shots.length - 2 && t > shots[i + 1].t) i++;
  const a = shots[Math.max(0, i - 1)], b = shots[i], c = shots[i + 1] || b, d = shots[i + 2] || c;
  const span = Math.max(1e-3, c.t - b.t);
  let u = Math.min(1, Math.max(0, (t - b.t) / span));
  u = u * u * (3 - 2 * u); // ease
  const cr = (p0, p1, p2, p3, out) => out.set(
    catmull(p0.x, p1.x, p2.x, p3.x, u), catmull(p0.y, p1.y, p2.y, p3.y, u), catmull(p0.z, p1.z, p2.z, p3.z, u));
  cr(a.pos, b.pos, c.pos, d.pos, P);
  L.copy(b.look).lerp(c.look, u);
  const fov = (b.fov ?? 70) + ((c.fov ?? 70) - (b.fov ?? 70)) * u;
  return { pos: P, look: L, fov };
}
const catmull = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
