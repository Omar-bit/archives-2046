// Escale: Berlin, 9 July 2006, the World Cup final (Italy - France) at the Olympiastadion.
// You walk onto the pitch among 69,000 fans and relive the moments: Zidane's chipped penalty, the
// 110th-minute headbutt and red card (staged with stylised players, facts only), and you play:
// the penalty shootout against a diving keeper, and a header challenge in homage to Zidane's two
// headed goals in the 1998 final. Client-only: it never touches the shared game state.
import { unlockLetter } from "../game/letters.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Text } from "@react-three/drei";
import * as THREE from "three";
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { award, banner } from "../game/progress.js";
import { playerPos } from "./targets.js";
import { place } from "./place.js";
import { KINDS } from "../game/eraCulture.js";
import { camFx } from "./cinematic.js";
import { Interiors } from "./Interiors.jsx";

const FONT = "/fonts/inter-400.woff", TITLE = "/fonts/orbitron-700.woff";
export const DE_ORIGIN = [300, 400];
const [OX, OZ] = DE_ORIGIN;
const W = (x, z) => [OX + x, OZ + z];
// pitch (scaled): x -20..20, z -32..32; the shootout goal is at z = -32
const PX = 20, PZ = 32, GOAL_W = 3.2, GOAL_H = 2.2, SPOT = [0, -23];
const FR = "#f8fafc", IT = "#1d4ed8"; // France played in white, Italy in blue that night
// a supporter's flat, through a door at the foot of the west stand
const DE_DOORS = [{ key: "de-home", x: OX - 27, z: OZ + 20, floor: 0, frame: true, center: [OX, OZ - 150], out: [OX - 25.5, OZ + 20], outYaw: -Math.PI / 2 }];

export const DE_FACTS = [
  { id: "final", kind: "culture", pos: [-24, 30], title: "9 juillet 2006, Berlin",
    text: "Finale de la Coupe du monde à l'Olympiastadion : Italie - France, 1-1 après prolongation. L'Italie gagne la séance de tirs au but 5 à 3 et remporte son quatrième titre mondial." },
  { id: "panenka", kind: "figure", pos: [24, 30], title: "La panenka de Zidane",
    text: "À la 7e minute, Zinédine Zidane ouvre le score sur penalty d'une frappe piquée qui touche la barre avant de franchir la ligne. Marco Materazzi égalise de la tête à la 19e minute." },
  { id: "red", kind: "mindset", pos: [-24, -8], title: "Le coup de tête (110e minute)",
    text: "En prolongation, après un échange de mots, Zidane donne un coup de tête dans la poitrine de Materazzi. Expulsé par l'arbitre argentin Horacio Elizondo, il quitte le terrain en passant près du trophée : c'est le dernier match de sa carrière. Il présentera ensuite ses excuses, notamment aux enfants qui l'ont vu." },
  { id: "ballon", kind: "figure", pos: [24, -8], title: "Ballon d'or du Mondial 2006",
    text: "Malgré l'expulsion, Zidane est élu meilleur joueur du tournoi. Le tir au but décisif de la finale est marqué par l'Italien Fabio Grosso." },
  { id: "1998", kind: "culture", pos: [-24, 10], title: "1998 : deux coups de tête en or",
    text: "Le 12 juillet 1998 au Stade de France, Zidane marque deux buts de la tête en finale contre le Brésil (3-0). La France est championne du monde pour la première fois." },
  { id: "fairplay", kind: "mindset", pos: [24, 10], title: "Garder son sang-froid",
    text: "Ce geste reste l'une des images les plus commentées de l'histoire du football. Il rappelle qu'un champion est aussi jugé sur sa maîtrise de soi : un carton rouge peut tout changer, même en finale." }
];

const de = {
  scene: { on: false, t: 0, seen: false },
  shoot: { on: false, kicks: 0, goals: 0, ball: null, keeper: 0, kx: 0 },
  head: { on: false, tries: 0, goals: 0, ball: null }
};

function say(text, speaker) { useStore.getState().say(text, speaker, null, { mood: "warm", source: "script" }); }
function objective(text) { useStore.setState({ tnObjective: text }); }

function box(cx, cz, w, d, h = Infinity) { const [x, z] = W(cx, cz); return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h }; }
function colliders() {
  return [
    box(0, -46, 80, 2), box(0, 46, 80, 2), box(-34, 0, 2, 92), box(34, 0, 2, 92),
    box(-GOAL_W - 0.1, -PZ - 0.6, 0.2, 1.4), box(GOAL_W + 0.1, -PZ - 0.6, 0.2, 1.4) // posts
  ];
}

export default function Stadium() {
  useEffect(() => {
    Object.assign(de.scene, { on: false, t: 0 }); Object.assign(de.shoot, { on: false, ball: null }); Object.assign(de.head, { on: false, ball: null });
    place.colliders = colliders();
    place.ceil = 30;
    place.targets = (p) => {
      const ts = [];
      const add = (lx, lz, t) => { const [x, z] = W(lx, lz); ts.push({ x, z, ...t }); };
      add(0, 40, { type: "de", id: "de-exit", label: "Retour au menu des mondes", act: () => { sfx("portal"); useStore.setState({ escale: false, tnObjective: null }); } });
      add(0, 0, { type: "de", id: "de-scene", label: "Revivre la 110e minute", act: startScene });
      add(...SPOT, { type: "de", id: "de-shoot", label: de.shoot.on ? "Tirer (visez avec la souris)" : "Séance de tirs au but", act: shoot });
      add(-8, -26, { type: "de", id: "de-head", label: "Défi de la tête : hommage à 1998", act: startHeader });
      for (const f of DE_FACTS) add(...f.pos, { type: "de", id: `de-f-${f.id}`, label: `Découvrir : ${f.title}`, act: () => openFact(f) });
      let best = null, bd = 2.8;
      for (const t of ts) { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < bd) { bd = d; best = t; } }
      return best;
    };
    objective("Vous êtes dans l'Olympiastadion. Approchez du rond central (E) pour revivre la 110e minute, puis tentez les tirs au but.");
    return () => { place.colliders = null; place.targets = null; place.ceil = null; useStore.setState({ tnObjective: null }); };
  }, []);
  return (
    <group>
      <directionalLight position={[OX + 30, 60, OZ + 20]} intensity={1.6} color="#fff7e6" castShadow shadow-mapSize={[1536, 1536]}
        shadow-camera-left={-50} shadow-camera-right={50} shadow-camera-top={50} shadow-camera-bottom={-50} shadow-camera-far={140} target-position={[OX, 0, OZ]} />
      <hemisphereLight args={["#dbeafe", "#14532d", 0.5]} />
      <Pitch />
      <Stands />
      <Floodlights />
      <Goal z={-PZ} />
      <Goal z={PZ} flip />
      <Trophy />
      <Scene110 />
      <Shootout />
      <Header />
      <Facts />
      <Interiors list={DE_DOORS} />
      <Billboard position={[OX, 3, OZ + 40]}><Text font={FONT} fontSize={0.3} color="#fff" outlineWidth={0.025} outlineColor="#0b1020">RETOUR AU MENU  |  E</Text></Billboard>
    </group>
  );
}

function openFact(f) {
  document.exitPointerLock?.();
  useStore.setState({ tnFact: f });
  const s = useStore.getState(), key = `de:${f.id}`;
  if (!(s.career.culture || []).includes(key)) {
    const career = { ...s.career, culture: [...(s.career.culture || []), key] };
    useStore.setState({ career });
    try { localStorage.setItem("a2046:career:v1", JSON.stringify(career)); } catch { /* private mode */ }
    sfx("revive"); award(150, "Découverte");
  } else sfx("click");
}

// ── the stadium ──
function Pitch() {
  const tex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 256; c.height = 512; const g = c.getContext("2d");
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? "#2f7d32" : "#388e3c"; g.fillRect(0, i * 32, 256, 32); }
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 3;
    g.strokeRect(8, 8, 240, 496); g.beginPath(); g.moveTo(8, 256); g.lineTo(248, 256); g.stroke();
    g.beginPath(); g.arc(128, 256, 36, 0, Math.PI * 2); g.stroke();
    g.strokeRect(58, 8, 140, 72); g.strokeRect(58, 432, 140, 72); g.strokeRect(98, 8, 60, 26); g.strokeRect(98, 478, 60, 26);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }, []);
  return <>
    <mesh rotation-x={-Math.PI / 2} position={[OX, 0.01, OZ]} receiveShadow><planeGeometry args={[PX * 2 + 2, PZ * 2 + 2]} /><meshStandardMaterial map={tex} roughness={0.95} /></mesh>
    <mesh rotation-x={-Math.PI / 2} position={[OX, 0, OZ]} receiveShadow><planeGeometry args={[70, 94]} /><meshStandardMaterial color="#9a3412" roughness={1} /></mesh>
  </>;
}

// 69,000 fans: instanced, coloured blue / white / tricolore, waving
function Stands() {
  const ref = useRef();
  const N = 2600;
  const data = useMemo(() => {
    const arr = [], col = new THREE.Color(), cols = [];
    for (let i = 0; i < N; i++) {
      const side = i % 4, row = Math.floor(i / 4) % 14, k = Math.floor(i / 56);
      const along = (k / (N / 56)) * 2 - 1;
      let x, z, ry;
      if (side < 2) { x = (side ? 1 : -1) * (28 + row * 0.9); z = along * 42; ry = side ? -Math.PI / 2 : Math.PI / 2; }
      else { z = (side === 3 ? 1 : -1) * (40 + row * 0.9); x = along * 30; ry = side === 3 ? Math.PI : 0; }
      arr.push({ x, z, y: 0.6 + row * 0.7, ry, ph: Math.random() * 6 });
      const fan = x > 0 ? (Math.random() < 0.7 ? IT : "#16a34a") : Math.random() < 0.4 ? "#1e3a8a" : Math.random() < 0.5 ? FR : "#dc2626";
      col.set(fan).offsetHSL(0, 0, (Math.random() - 0.5) * 0.1); cols.push(col.r, col.g, col.b);
    }
    return { arr, cols: new Float32Array(cols) };
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const reduced = useStore((s) => s.settings.reducedMotion);
  useEffect(() => {
    const m = ref.current; if (!m) return;
    m.instanceColor = new THREE.InstancedBufferAttribute(data.cols, 3);
  }, [data]);
  useFrame(({ clock }) => {
    const m = ref.current; if (!m) return;
    const t = clock.elapsedTime, roar = de.scene.on || de.shoot.ball || de.head.ball ? 1 : 0.25;
    data.arr.forEach((f, i) => {
      dummy.position.set(OX + f.x, f.y + (reduced ? 0 : Math.max(0, Math.sin(t * 6 + f.ph)) * 0.18 * roar), OZ + f.z);
      dummy.rotation.set(0, f.ry, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <>
    <instancedMesh ref={ref} args={[null, null, N]}><boxGeometry args={[0.45, 0.8, 0.3]} /><meshStandardMaterial roughness={0.9} /></instancedMesh>
    {/* the tiered concrete bowl */}
    {[[-1, 0], [1, 0]].map(([s]) => <mesh key={`x${s}`} position={[OX + s * 34, 4.5, OZ]} rotation-z={s * -0.62}><boxGeometry args={[0.6, 16, 90]} /><meshStandardMaterial color="#6b7280" /></mesh>)}
    {[[-1], [1]].map(([s]) => <mesh key={`z${s}`} position={[OX, 4.5, OZ + s * 46]} rotation-x={s * 0.62}><boxGeometry args={[70, 16, 0.6]} /><meshStandardMaterial color="#6b7280" /></mesh>)}
    {/* roof ring */}
    <mesh position={[OX, 15, OZ]} rotation-x={Math.PI / 2}><torusGeometry args={[46, 4, 4, 48]} /><meshStandardMaterial color="#d1d5db" metalness={0.4} roughness={0.5} /></mesh>
    <Billboard position={[OX, 13, OZ - 46]}><Text font={TITLE} fontSize={2} color="#fff" outlineWidth={0.08} outlineColor="#0b1020">ITALIE 1 - 1 FRANCE</Text></Billboard>
  </>;
}

function Floodlights() {
  return [[-30, -42], [30, -42], [-30, 42], [30, 42]].map(([x, z]) => <group key={`${x}${z}`} position={[OX + x, 0, OZ + z]}>
    <mesh position={[0, 11, 0]}><cylinderGeometry args={[0.25, 0.35, 22, 8]} /><meshStandardMaterial color="#9ca3af" /></mesh>
    <mesh position={[0, 22.5, 0]}><boxGeometry args={[4, 2, 0.5]} /><meshStandardMaterial color="#fff" emissive="#fffbeb" emissiveIntensity={3} /></mesh>
  </group>);
}

function Goal({ z, flip }) {
  const d = flip ? 1 : -1;
  const white = <meshStandardMaterial color="#ffffff" roughness={0.4} />;
  return <group position={[OX, 0, OZ + z]}>
    {[-GOAL_W, GOAL_W].map((x) => <mesh key={x} position={[x, GOAL_H / 2, 0]}><cylinderGeometry args={[0.07, 0.07, GOAL_H, 8]} />{white}</mesh>)}
    <mesh position={[0, GOAL_H, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.07, 0.07, GOAL_W * 2, 8]} />{white}</mesh>
    <mesh position={[0, GOAL_H / 2, d * 1.2]}><planeGeometry args={[GOAL_W * 2, GOAL_H]} /><meshStandardMaterial color="#fff" transparent opacity={0.25} side={THREE.DoubleSide} wireframe /></mesh>
  </group>;
}

function Trophy() {
  // the trophy on its plinth by the tunnel, the one Zidane walked past
  const [x, z] = W(6, 36);
  return <group position={[x, 0, z]}>
    <mesh position={[0, 0.5, 0]}><boxGeometry args={[0.8, 1, 0.8]} /><meshStandardMaterial color="#111827" /></mesh>
    <mesh position={[0, 1.25, 0]}><cylinderGeometry args={[0.12, 0.18, 0.5, 12]} /><meshStandardMaterial color="#fbbf24" metalness={1} roughness={0.2} /></mesh>
    <mesh position={[0, 1.65, 0]}><sphereGeometry args={[0.2, 16, 12]} /><meshStandardMaterial color="#fbbf24" metalness={1} roughness={0.2} /></mesh>
  </group>;
}

// a stylised footballer: shirt colour + number (no likeness)
function Footballer({ shirt, num, refRoot, shorts = "#111827", label }) {
  return <group ref={refRoot}>
    <group name="body">
      <mesh position={[0, 1.2, 0]} castShadow><capsuleGeometry args={[0.24, 0.6, 4, 8]} /><meshStandardMaterial color={shirt} /></mesh>
      <mesh position={[0, 1.85, 0]}><sphereGeometry args={[0.17, 14, 10]} /><meshStandardMaterial color="#c58b5f" /></mesh>
      <mesh position={[0, 0.6, 0]}><boxGeometry args={[0.42, 0.35, 0.3]} /><meshStandardMaterial color={shorts} /></mesh>
      {[-0.11, 0.11].map((x) => <mesh key={x} position={[x, 0.25, 0]}><capsuleGeometry args={[0.07, 0.4, 4, 6]} /><meshStandardMaterial color="#c58b5f" /></mesh>)}
      <Text font={TITLE} position={[0, 1.3, -0.26]} rotation-y={Math.PI} fontSize={0.26} color={shirt === FR ? "#1e3a8a" : "#fff"}>{String(num)}</Text>
    </group>
    {label && <Billboard position={[0, 2.5, 0]}><Text font={FONT} fontSize={0.2} color="#fff" outlineWidth={0.02} outlineColor="#0b1020">{label}</Text></Billboard>}
  </group>;
}

// ── 110th minute, staged: walk away, words, the headbutt, the fall, the red card, the walk past the trophy ──
function startScene() {
  if (de.scene.on) return;
  Object.assign(de.scene, { on: true, t: 0 });
  sfx("whoosh");
  objective("Regardez : finale 2006, 110e minute, 1-1 en prolongation.");
}
function Scene110() {
  const zz = useRef(), mm = useRef(), rf = useRef(), card = useRef(), cap = useRef(-1);
  const beats = useMemo(() => [
    [0, "110e minute. Zidane (n°10) et Materazzi (n°23) remontent le terrain côte à côte, des mots s'échangent."],
    [4, "Zidane s'éloigne, puis se retourne..."],
    [5.6, "Coup de tête dans la poitrine. Materazzi s'écroule. Le stade se fige."],
    [8, "Alerté par le quatrième arbitre, Horacio Elizondo sort le carton rouge."],
    [11, "Zidane quitte le terrain, passe à côté du trophée. C'était son dernier match."]
  ], []);
  useFrame((_, dt) => {
    const s = de.scene;
    if (!zz.current) return;
    const vis = s.on || s.seen;
    zz.current.visible = mm.current.visible = rf.current.visible = vis;
    if (!s.on) return;
    s.t += dt;
    const t = s.t;
    for (let i = beats.length - 1; i >= 0; i--) if (t >= beats[i][0]) { if (cap.current < i) { cap.current = i; useStore.getState().say(beats[i][1], "Berlin, 9 juillet 2006", null, { source: "script" }); if (i === 2) { sfx("impact", { vol: 0.9 }); sfx("glitch", { vol: 0.4 }); } if (i === 3) sfx("alarm", { vol: 0.3 }); } break; }
    // positions (local)
    const zPos = t < 4 ? [1.2, -2 + t * 0.6] : t < 5 ? [1.2 + (t - 4) * 1.8, 0.4] : t < 5.6 ? [3 - (t - 5) * 3, 0.4] : t < 11 ? [1.4, 0.4] : [1.4 + (t - 11) * 0.6, 0.4 + (t - 11) * 4.4];
    const mPos = [0, -2 + Math.min(t, 4) * 0.6];
    zz.current.position.set(OX + zPos[0], 0, OZ + zPos[1]);
    zz.current.rotation.y = t < 4 ? 0 : t < 5 ? Math.PI / 2 : t < 11 ? -Math.PI / 2 : 0;
    const lean = t > 5.3 && t < 5.9 ? Math.sin((t - 5.3) / 0.6 * Math.PI) * 0.7 : 0;
    zz.current.children[0].rotation.x = lean;
    mm.current.position.set(OX + mPos[0], 0, OZ + mPos[1]);
    mm.current.rotation.y = t < 4 ? 0 : Math.PI / 2;
    mm.current.children[0].rotation.z = t > 5.6 ? Math.min(Math.PI / 2, (t - 5.6) * 5) : 0; // falls
    mm.current.children[0].position.y = t > 5.6 ? -Math.min(0.75, (t - 5.6) * 2.5) : 0;
    const rx = t < 7 ? 12 - Math.max(0, t - 5.6) * 6 : 3.6;
    rf.current.position.set(OX + rx, 0, OZ + 2);
    rf.current.rotation.y = -Math.PI / 2;
    card.current.visible = t > 8 && t < 11.5;
    if (t > 15) {
      s.on = false; s.seen = true; cap.current = -1;
      award(250, "Moment d'histoire");
      unlockLetter("born"); banner({ kicker: "9 JUILLET 2006", title: "CARTON ROUGE", sub: "Le dernier match de Zidane. L'Italie gagnera aux tirs au but.", style: "rank" }, 4000);
      objective("À vous de jouer : séance de tirs au but au point de penalty (E), ou le défi de la tête près du but.");
    }
  });
  return <>
    <Footballer refRoot={zz} shirt={FR} num={10} label="Zidane (France)" />
    <Footballer refRoot={mm} shirt={IT} num={23} shorts="#fff" label="Materazzi (Italie)" />
    <group ref={rf}>
      <Footballer shirt="#eab308" num={""} shorts="#111827" label="L'arbitre" />
      <mesh ref={card} position={[0.35, 2.3, 0]}><boxGeometry args={[0.18, 0.26, 0.02]} /><meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.5} /></mesh>
    </group>
  </>;
}

// ── penalty shootout: 5 kicks vs a diving keeper; aim with the mouse (your view direction) ──
function shoot() {
  const s = de.shoot;
  if (s.ball) return;
  if (!s.on) { Object.assign(s, { on: true, kicks: 0, goals: 0 }); objective("Tirs au but : visez avec la souris, E pour frapper. L'Italie a marqué ses 5 tirs. Égalez-la !"); sfx("whoosh"); return; }
  const yaw = place.yaw ?? 0;
  // view direction: yaw 0 looks toward -z (the goal)
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  if (dz > -0.3) return useStore.getState().showToast("Tournez-vous vers le but pour tirer.");
  const dist = (-PZ - SPOT[1]) / dz, tx = SPOT[0] + dx * dist;
  s.keeper = [-1, 0, 1][Math.floor(Math.random() * 3)];
  s.ball = { t: 0, tx, dur: 0.75 };
  sfx("land", { force: 1, vol: 1 });
}
function Shootout() {
  const ball = useRef(), keeper = useRef(), [, tick] = useState(0);
  useFrame((_, dt) => {
    const s = de.shoot;
    if (ball.current) ball.current.visible = s.on || !!s.ball;
    if (keeper.current) keeper.current.visible = s.on || !!s.ball;
    if (!s.ball) { if (ball.current) ball.current.position.set(OX + SPOT[0], 0.2, OZ + SPOT[1] - 0.6); if (keeper.current) { keeper.current.position.set(OX, 0, OZ - PZ + 0.3); keeper.current.rotation.z = 0; } return; }
    const b = s.ball; b.t += dt;
    const k = Math.min(1, b.t / b.dur);
    ball.current.position.set(OX + SPOT[0] + (b.tx - SPOT[0]) * k, 0.2 + Math.sin(k * Math.PI) * 0.6 + k * 0.4, OZ + SPOT[1] - 0.6 + (-PZ - SPOT[1] + 0.6) * k);
    const kd = Math.min(1, b.t / 0.45);
    keeper.current.position.x = OX + s.keeper * 1.8 * kd;
    keeper.current.rotation.z = -s.keeper * 1.1 * kd;
    if (k >= 1 && !b.done) {
      b.done = true; s.kicks++;
      const kx = s.keeper * 1.8, inGoal = Math.abs(b.tx) < GOAL_W - 0.15, saved = inGoal && Math.abs(b.tx - kx) < 1.1;
      const scored = inGoal && !saved, panenka = scored && Math.abs(b.tx) < 0.8 && s.keeper !== 0;
      if (scored) { s.goals++; sfx("core"); award(panenka ? 300 : 150, panenka ? "Panenka !" : "But"); useStore.getState().showToast(panenka ? "PANENKA ! Comme Zidane à la 7e minute." : "BUT !"); }
      else { sfx("glitch", { vol: 0.5 }); useStore.getState().showToast(saved ? "Arrêt du gardien !" : "À côté !"); }
      tick((n) => n + 1);
    }
    if (b.t > 1.8) {
      s.ball = null;
      if (s.kicks >= 5) {
        s.on = false;
        const win = s.goals >= 5;
        banner({ kicker: "TIRS AU BUT", title: `${s.goals} / 5`, sub: win ? "Parfait : comme l'Italie ce soir-là !" : "L'Italie avait marqué ses 5 tirs. Réessayez (E au point de penalty).", style: "rank" }, 4000);
        award(win ? 1000 : s.goals * 80, win ? "Sans-faute" : "Séance terminée");
        if (win) sfx("success");
        objective("Essayez le défi de la tête près du but, ou découvrez les faits de la finale (piliers lumineux).");
      } else objective(`Tirs au but : ${s.goals} but(s) sur ${s.kicks} tir(s). Encore ${5 - s.kicks}.`);
    }
  });
  return <>
    <mesh ref={ball} visible={false} castShadow><icosahedronGeometry args={[0.18, 1]} /><meshStandardMaterial color="#f8fafc" roughness={0.5} flatShading /></mesh>
    <group ref={keeper} visible={false}><Footballer shirt="#16a34a" num={1} /></group>
    {(() => { const [x, z] = W(...SPOT); return <mesh position={[x, 0.02, z]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.2, 16]} /><meshBasicMaterial color="#fff" /></mesh>; })()}
  </>;
}

// ── header challenge: a cross comes in from the corner, jump to meet it near the penalty spot ──
const HEAD_POINT = [0, -26];
function startHeader() {
  const h = de.head;
  if (h.ball) return;
  if (!h.on) Object.assign(h, { on: true, tries: 0, goals: 0 });
  h.ball = { t: 0, from: [PX - 1, -PZ + 1], dur: 1.8, hit: false };
  objective("Défi de la tête : placez-vous sur la croix blanche et SAUTEZ (Espace) quand le ballon arrive !");
  sfx("whoosh");
}
function Header() {
  const ball = useRef();
  useFrame((_, dt) => {
    const h = de.head;
    if (!ball.current) return;
    ball.current.visible = !!h.ball;
    if (!h.ball) return;
    const b = h.ball; b.t += dt;
    if (!b.hit) {
      const k = Math.min(1.25, b.t / b.dur);
      const x = b.from[0] + (HEAD_POINT[0] - b.from[0]) * k, z = b.from[1] + (HEAD_POINT[1] - b.from[1]) * k;
      const y = 0.3 + Math.sin(Math.min(1, k) * Math.PI * 0.9) * 6 * (1 - k * 0.6) + (k > 0.9 ? 0 : 0);
      ball.current.position.set(OX + x, Math.max(0.2, y), OZ + z);
      const px = playerPos.x - OX, pz = playerPos.z - OZ, py = playerPos.y ?? 0;
      if (k > 0.75 && Math.hypot(px - x, pz - z) < 1.6 && py > 0.5 && Math.abs(ball.current.position.y - (py + 1.8)) < 1.2) {
        b.hit = true; b.t = 0; b.hx = x; b.hz = z; b.hy = ball.current.position.y; b.tx = (Math.random() - 0.5) * GOAL_W * 1.4;
        sfx("land", { force: 1 }); camFxShake();
      }
      if (k >= 1.25) { h.ball = null; h.tries++; sfx("click"); useStore.getState().showToast("Raté : sautez plus tôt, au moment où le ballon descend."); endHead(); }
    } else {
      const k = Math.min(1, b.t / 0.5);
      ball.current.position.set(OX + b.hx + (b.tx - b.hx) * k, b.hy - (b.hy - 0.8) * k, OZ + b.hz + (-PZ - b.hz) * k);
      if (k >= 1) { h.ball = null; h.tries++; h.goals++; sfx("core"); award(300, "But de la tête"); useStore.getState().showToast(h.goals >= 2 ? "DOUBLÉ DE LA TÊTE : comme Zidane en 1998 !" : "BUT DE LA TÊTE !"); endHead(); }
    }
  });
  const [cx, cz] = W(...HEAD_POINT);
  return <>
    <mesh ref={ball} visible={false} castShadow><icosahedronGeometry args={[0.18, 1]} /><meshStandardMaterial color="#f8fafc" flatShading /></mesh>
    <group position={[cx, 0.03, cz]} rotation-x={-Math.PI / 2}>
      <mesh rotation-z={Math.PI / 4}><planeGeometry args={[1.2, 0.12]} /><meshBasicMaterial color="#fff" /></mesh>
      <mesh rotation-z={-Math.PI / 4}><planeGeometry args={[1.2, 0.12]} /><meshBasicMaterial color="#fff" /></mesh>
    </group>
    {(() => { const [x, z] = W(-8, -26); return <Billboard position={[x, 2.4, z]}><Text font={FONT} fontSize={0.22} color="#fde68a" outlineWidth={0.02} outlineColor="#0b1020">DÉFI DE LA TÊTE  |  E</Text></Billboard>; })()}
  </>;
}
function camFxShake() { camFx.shake = 0.3; }
function endHead() {
  const h = de.head;
  if (h.tries >= 3) {
    h.on = false;
    banner({ kicker: "HOMMAGE À 1998", title: `${h.goals} BUT(S) DE LA TÊTE`, sub: h.goals >= 2 ? "Le doublé de Zidane contre le Brésil !" : "Zidane en avait marqué deux en finale. Réessayez !", style: "rank" }, 3500);
    if (h.goals >= 2) { sfx("success"); award(600, "Doublé"); }
  } else setTimeout(startHeader, 1200);
}

function Facts() {
  const seen = useStore((s) => s.career.culture || []);
  return DE_FACTS.map((f) => {
    const [wx, wz] = W(...f.pos), k = KINDS[f.kind], got = seen.includes(`de:${f.id}`);
    return <group key={f.id} position={[wx, 0, wz]}>
      <mesh position={[0, 0.6, 0]} castShadow><cylinderGeometry args={[0.45, 0.55, 1.2, 8]} /><meshStandardMaterial color="#1f2937" /></mesh>
      <mesh position={[0, 1.25, 0]}><octahedronGeometry args={[0.22, 0]} /><meshStandardMaterial color={k.color} emissive={k.color} emissiveIntensity={got ? 0.4 : 1.8} /></mesh>
      <Billboard position={[0, 2.1, 0]}>
        <Text font={FONT} fontSize={0.15} color={k.color} outlineWidth={0.014} outlineColor="#0b1020">{k.label.toUpperCase()}{got ? "  |  DÉCOUVERT" : ""}</Text>
        <Text font={FONT} position={[0, -0.24, 0]} fontSize={0.18} color="#fff" outlineWidth={0.016} outlineColor="#0b1020" maxWidth={4} textAlign="center">{f.title}</Text>
      </Billboard>
    </group>;
  });
}
