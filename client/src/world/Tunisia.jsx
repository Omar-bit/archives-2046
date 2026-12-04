// Escale en Tunisie: a seaside level at Sidi Bou Saïd. White-and-blue village, beach, a sea you
// can swim in, a pier with a diving tower. Activities instead of quizzes: rescue a swimmer in
// distress, race the "Mellouli" ghost through eight buoys, dive from the tower, pick jasmine for
// the café, pet the village cat, discover real facts about Tunisia. Client-only (never touches the
// shared game state), so it can't break solo or co-op.
import SkyDome from "./SkyDome.jsx";
import { unlockLetter } from "../game/letters.js";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Sky, Text } from "@react-three/drei";
import * as THREE from "three";
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { award, banner } from "../game/progress.js";
import { playerPos } from "./targets.js";
import { place } from "./place.js";
import { surface } from "./textures.js";
import { Model, ModelBoundary, FallbackPerson } from "./Expedition.jsx";
import { npcIdOf } from "../ui/npcChatOpen.js";
import { KINDS } from "../game/eraCulture.js";
import { Interiors } from "./Interiors.jsx";
import { TN_ORIGIN, TN_FACTS, TN_PEOPLE, TN_BUOYS, TN_SWIMMER, TN_JASMINE } from "../game/tunisia.js";

const FONT = "/fonts/inter-400.woff", TITLE = "/fonts/orbitron-700.woff";
const [OX, OZ] = TN_ORIGIN;
const W = (x, z) => [OX + x, OZ + z];
const WATER = 0;

// ground height (local): village terrace, sandy beach, shelving seabed
export function terrainLocal(x, z) {
  if (z < -2) return 0.6;
  if (z < 6) return 0.6 - ((z + 2) / 8) * 1.2;
  if (z < 12) return -0.6 - ((z - 6) / 6) * 1.4;
  if (z < 22) return -2 - ((z - 12) / 10) * 2;
  return -4;
}

// ── activity state (local to this level) ──
export const tn = {
  rescue: "idle",  // idle | active | towing | done
  swimmer: { x: TN_SWIMMER[0], z: TN_SWIMMER[1] },
  race: { on: false, next: 0, t0: 0, ghost: 0, done: false },
  jasmine: new Set(), teaDone: false,
  dives: 0
};

function say(text, speaker) { useStore.getState().say(text, speaker, null, { mood: "warm", source: "script" }); }
function objective(text) { useStore.setState({ tnObjective: text }); }

// ── colliders (world space) ──
function box(cx, cz, w, d, h = Infinity) { const [x, z] = W(cx, cz); return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h }; }
const HOUSES = [
  // left side of the village street
  [-12, -8, 8, 5, 5], [-13, -18, 9, 7, 6.5], [-12, -28, 8, 6, 5], [-26, -14, 8, 10, 7], [-24, -30, 10, 8, 5.5],
  // right side
  [16, -9, 7, 5, 5], [20, -20, 8, 6, 6], [24, -30, 8, 7, 5], [30, -12, 6, 8, 5.5],
  // back row (with the dome house)
  [-2, -42, 14, 5, 6], [14, -42, 8, 5, 5]
];
const PIER = { x: -26, z0: -2, z1: 18 };
// three houses open their doors (door point, outward normal); the rooms are built far behind the village
const door = (key, n, lx, lz, nx, nz) => {
  const [x, z] = W(lx, lz), [ox, oz] = W(lx + nx * 1.4, lz + nz * 1.4);
  return { key, x: x + nx * 0.3, z: z + nz * 0.3, floor: 0.6, center: W(-100 + n * 30, -200), out: [ox, oz], outYaw: Math.atan2(-nx, -nz) };
};
const TN_DOORS = [door("tn-dar", 0, -8.5, -18, 1, 0), door("tn-atelier", 1, 12.5, -9, -1, 0), door("tn-peche", 2, 14, -39.5, 0, 1)];
function buildColliders() {
  const list = [
    box(0, -48, 120, 2), box(-60, 20, 2, 140), box(60, 20, 2, 140), box(0, 92, 120, 2), // bounds
    ...HOUSES.map(([x, z, w, d]) => box(x, z, w, d)),
    box(10, -24.5, 4, 0.6, 1), // café counter
    box(PIER.x, (PIER.z0 + PIER.z1) / 2, 2.6, PIER.z1 - PIER.z0, 0.8) // pier deck
  ];
  // diving tower steps at the end of the pier (each step < 0.45 m higher than the last)
  [1.2, 1.6, 2.0, 2.4, 2.8].forEach((h, i) => list.push(box(PIER.x, PIER.z1 - 3.4 + i * 0.7, 2.6, 0.7, h)));
  return list;
}

function nearest(p, list, max) {
  let best = null, bd = max;
  for (const t of list) { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < bd) { bd = d; best = t; } }
  return best;
}

export default function Tunisia() {
  const [, force] = useState(0);
  useEffect(() => {
    place.terrain = (x, z) => terrainLocal(x - OX, z - OZ);
    place.water = WATER;
    place.colliders = buildColliders();
    place.onDive = (v) => {
      tn.dives++;
      const pts = Math.round(80 + v * 18);
      award(pts, "Plongeon");
      banner({ kicker: "PLONGEON", title: v > 9 ? "SPECTACULAIRE !" : "SPLASH !", sub: `Hauteur de chute : ${(v * v / 44).toFixed(1)} m`, style: "combo" }, 2000);
    };
    place.targets = (p, yaw) => {
      const ts = [];
      const add = (lx, lz, t) => { const [x, z] = W(lx, lz); ts.push({ x, z, ...t }); };
      add(0, -40.5, { type: "tn", id: "tn-exit", label: "Revenir aux Archives", act: () => { sfx("portal"); useStore.setState({ escale: false, tnObjective: null }); } });
      const chat = (k) => { const p = TN_PEOPLE[k]; return { id: k, name: p.name, role: `${p.role}  |  Sidi Bou Saïd`, year: "Aujourd'hui", focus: [W(...p.pos)[0], terrainLocal(...p.pos) + 1.62, W(...p.pos)[1]], hello: p.hello, fallback: "Pardon, avec le bruit des vagues je n'ai pas bien entendu. Tu peux répéter ?", color: "#38bdf8" }; };
      add(...TN_PEOPLE.amine.pos, { type: "tn", id: "tn-amine", label: "Parler à Amine, maître-nageur  (T : discuter librement)", act: talkAmine, chat: chat("amine") });
      add(...TN_PEOPLE.sana.pos, { type: "tn", id: "tn-sana", label: "Parler à Coach Sana : le défi Mellouli  (T : discuter)", act: talkSana, chat: chat("sana") });
      add(...TN_PEOPLE.hedi.pos, { type: "tn", id: "tn-hedi", label: "Parler à Am Hédi, le cafetier  (T : discuter)", act: talkHedi, chat: chat("hedi") });
      for (const f of TN_FACTS) add(...f.pos, { type: "tn", id: `tn-f-${f.id}`, label: `Découvrir : ${f.title}`, act: () => openFact(f) });
      const t = nearest(p, ts, 3.2);
      return t;
    };
    objective("Explorez le village, puis descendez à la plage voir Amine, le maître-nageur.");
    force(1);
    return () => { place.terrain = null; place.water = null; place.colliders = null; place.targets = null; place.onDive = null; useStore.setState({ tnObjective: null }); };
  }, []);
  return (
    <group>
      <SkyDome sunPosition={[60, 30, 120]} turbidity={3} rayleigh={0.9} mieCoefficient={0.004} mieDirectionalG={0.85} />
      <directionalLight position={[OX + 40, 50, OZ + 60]} intensity={2} color="#fff1d6" castShadow shadow-mapSize={[1536, 1536]}
        shadow-camera-left={-60} shadow-camera-right={60} shadow-camera-top={60} shadow-camera-bottom={-60} shadow-camera-far={160} target-position={[OX, 0, OZ]} />
      <hemisphereLight args={["#e0f2fe", "#d6c29a", 0.45]} />
      <Ground />
      <Sea />
      <Village />
      <Pier />
      <Beach />
      <People />
      <Rescue />
      <Race />
      <Jasmine />
      <Cat />
      <Facts />
      <ExitArch />
      <Interiors list={TN_DOORS} />
    </group>
  );
}

// ── dialogue + activities ──
function talkAmine() {
  const a = TN_PEOPLE.amine;
  if (tn.rescue === "idle") { tn.rescue = "active"; say(a.hello, `${a.name}, ${a.role}`); sfx("alarm", { vol: 0.35 }); objective("Sauvetage : nagez jusqu'au baigneur en difficulté (bouée rouge au large) et ramenez-le sur la plage."); }
  else if (tn.rescue === "done") say(a.after, `${a.name}, ${a.role}`);
  else say(a.during, `${a.name}, ${a.role}`);
}
function talkSana() {
  const s = TN_PEOPLE.sana;
  if (tn.race.done) return say(s.after, `${s.name}, ${s.role}`);
  say(s.hello, `${s.name}, ${s.role}`);
  Object.assign(tn.race, { on: true, next: 0, t0: performance.now(), ghost: 0 });
  sfx("whoosh");
  objective("Défi Mellouli : nagez dans les 8 bouées lumineuses dans l'ordre, avant le nageur fantôme !");
}
function talkHedi() {
  const h = TN_PEOPLE.hedi;
  if (tn.teaDone) return say(h.after, `${h.name}, ${h.role}`);
  if (tn.jasmine.size >= TN_JASMINE.length) {
    tn.teaDone = true; say(h.after, `${h.name}, ${h.role}`); sfx("success"); award(500, "Thé à la menthe");
    banner({ kicker: "TRADITION", title: "THÉ AUX PIGNONS", sub: "et un machmoum de jasmin", style: "rank" });
    objective("Le village vous a adopté. Il reste la mer : sauvetage, défi Mellouli, plongeons !");
  } else { say(h.hello, `${h.name}, ${h.role}`); objective(`Cueillez le jasmin dans les ruelles : ${tn.jasmine.size} / ${TN_JASMINE.length}`); }
}
function openFact(f) {
  document.exitPointerLock?.();
  useStore.setState({ tnFact: f });
  const s = useStore.getState(), key = `tn:${f.id}`;
  if (!(s.career.culture || []).includes(key)) {
    const career = { ...s.career, culture: [...(s.career.culture || []), key] };
    useStore.setState({ career });
    try { localStorage.setItem("a2046:career:v1", JSON.stringify(career)); } catch { /* private mode */ }
    sfx("revive"); award(150, "Découverte");
  } else sfx("click");
}

// ── world ──
function Ground() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(120, 140, 120, 140);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i) + 20; // plane spans z -50..90 (local)
      pos.setZ(i, z);
      const y = terrainLocal(x, z); pos.setY(i, y);
      c.set(z < -2 ? "#e9e4d8" : y > -0.7 ? "#e8d3a2" : "#c9b48a").offsetHSL(0, 0, (Math.random() - 0.5) * 0.03);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const tex = useMemo(() => surface("pavement", [30, 35]), []);
  return <mesh geometry={geo} position={[OX, 0, OZ]} receiveShadow>
    <meshStandardMaterial vertexColors roughness={0.95} bumpMap={tex.bumpMap} bumpScale={0.25} />
  </mesh>;
}

function Sea() {
  const mat = useRef();
  const tex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    g.fillStyle = "#1b7fb8"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.1})`; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); const x = Math.random() * 256, y = Math.random() * 256; g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 4, x + 22, y); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  useFrame((_, dt) => { tex.offset.x += dt * 0.006; tex.offset.y += dt * 0.011; });
  return <>
    <mesh ref={mat} rotation-x={-Math.PI / 2} position={[OX, WATER, OZ + 46]}>
      <planeGeometry args={[220, 100]} />
      <meshStandardMaterial map={tex} color="#7dd3fc" transparent opacity={0.82} roughness={0.08} metalness={0.25} depthWrite={false} />
    </mesh>
    {/* far sea to the horizon */}
    <mesh rotation-x={-Math.PI / 2} position={[OX, WATER - 0.02, OZ + 300]}><planeGeometry args={[900, 400]} /><meshStandardMaterial color="#1e6fa3" roughness={0.1} metalness={0.3} /></mesh>
    {/* foam line on the shore */}
    <mesh rotation-x={-Math.PI / 2} position={[OX, WATER + 0.01, OZ + 3]}><planeGeometry args={[120, 0.6]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.55} /></mesh>
  </>;
}

const whiteMat = new THREE.MeshStandardMaterial({ color: "#f8f6f1", roughness: 0.92 });
const blueMat = new THREE.MeshStandardMaterial({ color: "#1d6fd1", roughness: 0.55 });
function House({ x, z, w, d, h, dome }) {
  const [wx, wz] = W(x, z);
  const front = z < -38 ? 1 : x < 0 ? 1 : -1; // doors face the street
  const facing = z < -38 ? 0 : Math.PI / 2 * front;
  return <group position={[wx, 0.6, wz]}>
    <mesh material={whiteMat} position={[0, h / 2, 0]} castShadow receiveShadow><boxGeometry args={[w, h, d]} /></mesh>
    <mesh material={whiteMat} position={[0, h + 0.12, 0]}><boxGeometry args={[w + 0.3, 0.24, d + 0.3]} /></mesh>
    {dome && <mesh material={whiteMat} position={[0, h + 0.2, 0]}><sphereGeometry args={[Math.min(w, d) * 0.28, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>}
    <group rotation-y={facing}>
      {/* arched blue door with studs, blue windows with moucharabieh grilles */}
      <group position={[0, 0, (z < -38 ? d : w) / 2 + 0.02]}>
        <mesh material={blueMat} position={[0, 1.1, 0]}><boxGeometry args={[1.3, 2.2, 0.08]} /></mesh>
        <mesh material={blueMat} position={[0, 2.2, 0]}><cylinderGeometry args={[0.65, 0.65, 0.08, 20, 1, false, 0, Math.PI]} /></mesh>
        {[-0.35, 0, 0.35].flatMap((sx) => [0.6, 1.1, 1.6].map((sy) => <mesh key={`${sx}${sy}`} position={[sx, sy, 0.06]}><sphereGeometry args={[0.035, 6, 4]} /><meshStandardMaterial color="#111827" /></mesh>))}
        {[-1, 1].map((s) => <group key={s} position={[s * Math.min(2.2, (z < -38 ? w : d) / 2 - 0.8), 2.6, 0]}>
          <mesh material={blueMat}><boxGeometry args={[0.9, 1.1, 0.1]} /></mesh>
          {[-0.25, 0, 0.25].map((gx) => <mesh key={gx} position={[gx, 0, 0.07]}><boxGeometry args={[0.04, 1, 0.04]} /><meshStandardMaterial color="#e0f2fe" /></mesh>)}
        </group>)}
      </group>
    </group>
    {/* bougainvillea climbing the wall */}
    <mesh position={[w / 2 - 0.3, h * 0.65, d / 2]}><icosahedronGeometry args={[0.9, 0]} /><meshStandardMaterial color="#db2777" roughness={0.9} /></mesh>
  </group>;
}

function Palm({ x, z, h = 6 }) {
  const [wx, wz] = W(x, z);
  return <group position={[wx, terrainLocal(x, z), wz]}>
    <mesh position={[0, h / 2, 0]} rotation-z={0.06} castShadow><cylinderGeometry args={[0.14, 0.24, h, 8]} /><meshStandardMaterial color="#8b6b43" roughness={1} /></mesh>
    {Array.from({ length: 8 }, (_, i) => <mesh key={i} position={[Math.sin(i * 0.785) * 1.1, h - 0.2, Math.cos(i * 0.785) * 1.1]} rotation={[Math.cos(i * 0.785) * 0.9, 0, -Math.sin(i * 0.785) * 0.9]} castShadow>
      <boxGeometry args={[0.5, 0.05, 2.4]} /><meshStandardMaterial color="#3f7d2e" roughness={0.8} /></mesh>)}
  </group>;
}

function Village() {
  return <>
    {HOUSES.map(([x, z, w, d, h], i) => <House key={i} x={x} z={z} w={w} d={d} h={h} dome={i === 9 || i === 3} />)}
    {/* a white minaret-like tower and the café terrace */}
    <group position={[OX - 8, 0.6, OZ - 42]}><mesh material={whiteMat} position={[0, 5, 0]} castShadow><boxGeometry args={[2, 10, 2]} /></mesh><mesh material={whiteMat} position={[0, 10.6, 0]}><boxGeometry args={[1.5, 1.2, 1.5]} /></mesh><mesh material={blueMat} position={[0, 11.5, 0]}><coneGeometry args={[0.9, 0.9, 4]} /></mesh></group>
    <group position={[OX + 10, 0.6, OZ - 22]}>
      <mesh position={[0, 3, -1]}><boxGeometry args={[7, 0.1, 5]} /><meshStandardMaterial color="#b45309" /></mesh>
      {[[-2.5, 1.2], [2.5, 1.2], [-2.5, -3], [2.5, -3]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, 1.5, z]}><cylinderGeometry args={[0.07, 0.07, 3, 6]} /><meshStandardMaterial color="#78350f" /></mesh>)}
      <mesh position={[0, 0.5, -2.5]}><boxGeometry args={[4, 1, 0.6]} /><meshStandardMaterial color="#1d6fd1" /></mesh>
      {[[-1.8, 0.5], [1.5, 0.8]].map(([x, z]) => <group key={x} position={[x, 0, z]}><mesh position={[0, 0.7, 0]}><cylinderGeometry args={[0.45, 0.45, 0.05, 16]} /><meshStandardMaterial color="#f8fafc" /></mesh><mesh position={[0, 0.35, 0]}><cylinderGeometry args={[0.05, 0.05, 0.7, 6]} /><meshStandardMaterial color="#1f2937" /></mesh><mesh position={[0, 0.8, 0]}><cylinderGeometry args={[0.05, 0.04, 0.12, 8]} /><meshStandardMaterial color="#fef3c7" transparent opacity={0.8} /></mesh></group>)}
      <Billboard position={[0, 3.6, -1]}><Text font={TITLE} fontSize={0.36} color="#1d6fd1" outlineWidth={0.02} outlineColor="#fff">CAFÉ DES DÉLICES</Text></Billboard>
    </group>
    {[[-6, -4], [6, -4], [-20, -2], [22, -2], [-34, 0], [34, 0], [4, -32], [-30, -24]].map(([x, z], i) => <Palm key={i} x={x} z={z} h={5 + (i % 3)} />)}
    {/* Tunisian flag on a pole */}
    <TunisianFlag position={[OX - 4, 0.6, OZ - 38]} />
  </>;
}

export function TunisianFlag({ position, scale = 1 }) {
  const ref = useRef();
  const reduced = useStore((s) => s.settings.reducedMotion);
  useFrame(({ clock }) => { if (ref.current && !reduced) ref.current.rotation.y = Math.sin(clock.elapsedTime * 1.3) * 0.12; });
  return <group position={position} scale={scale}>
    <mesh position={[0, 3.5, 0]}><cylinderGeometry args={[0.05, 0.06, 7, 8]} /><meshStandardMaterial color="#d1d5db" metalness={0.7} roughness={0.3} /></mesh>
    <group ref={ref} position={[0, 6.2, 0]}>
      <group position={[1.05, 0, 0]}>
        <mesh><planeGeometry args={[2.1, 1.4]} /><meshStandardMaterial color="#e70013" side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, 0, 0.005]}><circleGeometry args={[0.35, 32]} /><meshStandardMaterial color="#ffffff" side={THREE.DoubleSide} /></mesh>
        {/* red crescent (two discs) and a five-pointed star */}
        <mesh position={[-0.04, 0, 0.01]}><circleGeometry args={[0.26, 32]} /><meshStandardMaterial color="#e70013" side={THREE.DoubleSide} /></mesh>
        <mesh position={[0.03, 0, 0.015]}><circleGeometry args={[0.21, 32]} /><meshStandardMaterial color="#ffffff" side={THREE.DoubleSide} /></mesh>
        <mesh position={[0.08, 0, 0.02]} rotation-z={Math.PI / 2}><circleGeometry args={[0.12, 5]} /><meshStandardMaterial color="#e70013" side={THREE.DoubleSide} /></mesh>
      </group>
    </group>
  </group>;
}

function Pier() {
  const [x, z0] = W(PIER.x, PIER.z0), z1 = OZ + PIER.z1, len = PIER.z1 - PIER.z0;
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ color: "#8b5a2b", roughness: 0.9 }), []);
  return <group>
    <mesh material={wood} position={[x, 0.75, z0 + len / 2]} castShadow receiveShadow><boxGeometry args={[2.6, 0.1, len]} /></mesh>
    {Array.from({ length: 8 }, (_, i) => [-1.1, 1.1].map((s) => <mesh key={`${i}${s}`} material={wood} position={[x + s, -1.5, z0 + 1 + i * 2.6]}><cylinderGeometry args={[0.12, 0.12, 4.6, 6]} /></mesh>))}
    {[1.2, 1.6, 2.0, 2.4, 2.8].map((h, i) => <mesh key={h} material={whiteMat} position={[x, h / 2, z1 - 3.4 + i * 0.7]} castShadow><boxGeometry args={[2.6, h, 0.7]} /></mesh>)}
    <mesh material={blueMat} position={[x, 2.85, z1 - 0.3]}><boxGeometry args={[1, 0.1, 2]} /></mesh>
    <Billboard position={[x, 4.4, z1 - 1]}><Text font={TITLE} fontSize={0.3} color="#fff" outlineWidth={0.02} outlineColor="#1d6fd1">PLONGEOIR</Text></Billboard>
  </group>;
}

function Beach() {
  // parasols, a fishing boat (flouka) and the lifeguard tower
  return <>
    {[[-10, 1], [-4, 2], [18, 1.5], [26, 2.5], [-14, 3]].map(([x, z], i) => { const [wx, wz] = W(x, z); const y = terrainLocal(x, z); return <group key={i} position={[wx, y, wz]}>
      <mesh position={[0, 1.2, 0]}><cylinderGeometry args={[0.04, 0.04, 2.4, 6]} /><meshStandardMaterial color="#f8fafc" /></mesh>
      <mesh position={[0, 2.35, 0]}><coneGeometry args={[1.4, 0.6, 12, 1, true]} /><meshStandardMaterial color={i % 2 ? "#e70013" : "#1d6fd1"} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0.9, 0.12, 0.4]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.8, 1.8]} /><meshStandardMaterial color={i % 2 ? "#fde68a" : "#f8fafc"} /></mesh>
    </group>; })}
    <Boat x={30} z={28} color="#1d6fd1" />
    <Boat x={-38} z={40} color="#e70013" />
    {(() => { const [wx, wz] = W(TN_PEOPLE.amine.pos[0] + 2.5, 0.5); return <group position={[wx, 0.1, wz]}>
      {[[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].map(([a, b]) => <mesh key={`${a}${b}`} position={[a, 1.3, b]}><cylinderGeometry args={[0.07, 0.07, 2.6, 6]} /><meshStandardMaterial color="#f8fafc" /></mesh>)}
      <mesh position={[0, 2.7, 0]}><boxGeometry args={[2, 0.15, 2]} /><meshStandardMaterial color="#e70013" /></mesh>
      <mesh position={[0, 3.6, 0]}><coneGeometry args={[1.5, 0.8, 4]} /><meshStandardMaterial color="#f8fafc" /></mesh>
    </group>; })()}
  </>;
}

function Boat({ x, z, color }) {
  const ref = useRef();
  useFrame(({ clock }) => { if (ref.current) { ref.current.position.y = Math.sin(clock.elapsedTime + x) * 0.08; ref.current.rotation.z = Math.sin(clock.elapsedTime * 0.8 + z) * 0.04; } });
  const [wx, wz] = W(x, z);
  return <group position={[wx, 0, wz]}><group ref={ref}>
    <mesh position={[0, 0.2, 0]} castShadow><boxGeometry args={[1.6, 0.6, 4.5]} /><meshStandardMaterial color="#f8fafc" /></mesh>
    <mesh position={[0, 0.48, 0]}><boxGeometry args={[1.65, 0.12, 4.55]} /><meshStandardMaterial color={color} /></mesh>
    <mesh position={[0, 0.6, 2.4]} rotation-x={0.6}><coneGeometry args={[0.6, 1, 4]} /><meshStandardMaterial color="#f8fafc" /></mesh>
    <mesh position={[0, 2.4, 0]}><cylinderGeometry args={[0.05, 0.05, 4, 6]} /><meshStandardMaterial color="#78350f" /></mesh>
    <mesh position={[0.6, 2.6, 0]} rotation-y={Math.PI / 2}><planeGeometry args={[2.4, 2.8]} /><meshStandardMaterial color="#fef3c7" side={THREE.DoubleSide} /></mesh>
  </group></group>;
}

function Person({ id, p, talking }) {
  const near = useStore((s) => s.nearTarget?.id === `tn-${id}`);
  const [wx, wz] = W(...p.pos);
  const g = useRef();
  useFrame(() => { if (g.current) g.current.rotation.y = Math.atan2(playerPos.x - wx, playerPos.z - wz); });
  return <group position={[wx, terrainLocal(...p.pos), wz]}>
    <group ref={g}><ModelBoundary fallback={<FallbackPerson color="#1d6fd1" />}><Suspense fallback={<FallbackPerson color="#1d6fd1" />}><Model name={p.model} character height={1.8} talking={talking || near} speakerId={npcIdOf(p.name)} /></Suspense></ModelBoundary></group>
    <Billboard position={[0, 2.4, 0]}>
      <Text font={FONT} fontSize={0.2} color="#fff" outlineWidth={0.02} outlineColor="#0b1020">{p.name}</Text>
      <Text font={FONT} position={[0, -0.27, 0]} fontSize={0.13} color="#fde68a" outlineWidth={0.012} outlineColor="#0b1020">{near ? "E  |  PARLER" : p.role.toUpperCase()}</Text>
    </Billboard>
  </group>;
}
function People() { return Object.entries(TN_PEOPLE).map(([id, p]) => <Person key={id} id={id} p={p} />); }

// ── the rescue: a swimmer in distress, tow them back to the sand ──
function Rescue() {
  const g = useRef(), arm = useRef(), ring = useRef(), shout = useRef(0);
  useFrame(({ clock }, dt) => {
    const s = tn.swimmer, t = clock.elapsedTime;
    if (!g.current) return;
    g.current.visible = tn.rescue !== "idle" && tn.rescue !== "done";
    if (!g.current.visible) return;
    const [px, pz] = [playerPos.x - OX, playerPos.z - OZ];
    if (tn.rescue === "active") {
      g.current.position.set(OX + s.x, -0.35 + Math.sin(t * 5) * 0.18, OZ + s.z); // bobbing, struggling
      if (arm.current) arm.current.rotation.z = Math.sin(t * 9) * 0.9;
      if ((shout.current -= dt) < 0) { shout.current = 4; useStore.getState().say("Au secours ! À l'aide !", "Baigneur en difficulté", null, { append: true, mood: "uneasy", source: "script" }); }
      if (Math.hypot(px - s.x, pz - s.z) < 1.8) {
        tn.rescue = "towing"; sfx("pickup"); award(200, "Baigneur rattrapé");
        objective("Ramenez le baigneur jusqu'au sable. Il s'accroche à vous !");
        useStore.getState().say("Merci... je n'ai plus de forces... ramène-moi au bord !", "Baigneur", null, { mood: "uneasy", source: "script" });
      }
    } else if (tn.rescue === "towing") {
      // follows just behind the player, on the surface
      s.x += (px - s.x) * Math.min(1, dt * 3); s.z += (pz + 1.2 - s.z) * Math.min(1, dt * 3);
      g.current.position.set(OX + s.x, Math.max(-0.4, terrainLocal(s.x, s.z) + 0.2), OZ + s.z);
      if (arm.current) arm.current.rotation.z = 0.3;
      if (pz < 3 && terrainLocal(px, pz) > -0.4) {
        tn.rescue = "done"; sfx("success"); sfx("core");
        award(800, "Sauvetage");
        unlockLetter("sea"); banner({ kicker: "SAUVETAGE RÉUSSI", title: "VIE SAUVÉE", sub: "Amine vous salue : un vrai sauveteur !", style: "rank" }, 4000);
        useStore.setState({ confetti: performance.now() });
        objective("Bravo ! Essayez le défi Mellouli avec Coach Sana, ou le plongeoir au bout du ponton.");
        useStore.getState().say(TN_PEOPLE.amine.after, "Amine, maître-nageur", null, { mood: "warm", source: "script", append: true });
      }
    }
    if (ring.current) ring.current.visible = tn.rescue === "active";
  });
  return <group ref={g} visible={false}>
    <mesh position={[0, 0.9, 0]}><sphereGeometry args={[0.2, 14, 10]} /><meshStandardMaterial color="#c08457" /></mesh>
    <mesh position={[0, 0.45, 0]}><capsuleGeometry args={[0.2, 0.5, 4, 8]} /><meshStandardMaterial color="#f97316" /></mesh>
    <group ref={arm} position={[0.2, 0.7, 0]}><mesh position={[0.15, 0.3, 0]}><capsuleGeometry args={[0.06, 0.5, 4, 6]} /><meshStandardMaterial color="#c08457" /></mesh></group>
    <mesh ref={ring} position={[0, 0.4, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[1.4, 0.06, 8, 32]} /><meshBasicMaterial color="#ef4444" /></mesh>
    <Billboard position={[0, 1.8, 0]}><Text font={TITLE} fontSize={0.32} color="#fff" outlineWidth={0.03} outlineColor="#ef4444">AU SECOURS !</Text></Billboard>
  </group>;
}

// ── the Mellouli race: 8 buoys in order against a ghost swimmer ──
function Race() {
  const buoys = useRef([]), ghost = useRef(), [, tick] = useState(0);
  const GHOST_SPEED = 2.6; // m/s along the course (beatable with strokes)
  const course = useMemo(() => [[PIER.x + 6, 6], ...TN_BUOYS], []);
  useFrame(({ clock }) => {
    const r = tn.race, t = clock.elapsedTime;
    buoys.current.forEach((b, i) => {
      if (!b) return;
      const active = r.on && i === r.next;
      b.scale.setScalar(active ? 1.3 + Math.sin(t * 6) * 0.1 : 1);
      b.children[0].material.emissiveIntensity = active ? 2.5 : i < r.next && r.on ? 0.1 : 0.6;
    });
    if (!r.on) { if (ghost.current) ghost.current.visible = false; return; }
    const el = (performance.now() - r.t0) / 1000, dist = el * GHOST_SPEED;
    // ghost position along the polyline
    let left = dist, gx = course[0][0], gz = course[0][1];
    for (let i = 0; i < course.length - 1; i++) {
      const [ax, az] = course[i], [bx, bz] = course[i + 1], L = Math.hypot(bx - ax, bz - az);
      if (left <= L) { gx = ax + (bx - ax) * left / L; gz = az + (bz - az) * left / L; break; }
      left -= L; gx = bx; gz = bz;
    }
    if (ghost.current) { ghost.current.visible = true; ghost.current.position.set(OX + gx, -0.25, OZ + gz); }
    const [bx, bz] = TN_BUOYS[r.next], px = playerPos.x - OX, pz = playerPos.z - OZ;
    if (Math.hypot(px - bx, pz - bz) < 2.4) {
      r.next++; sfx("pickup", { pitch: 1 + r.next * 0.06 }); award(60, "Bouée");
      if (r.next >= TN_BUOYS.length) {
        r.on = false; r.done = true;
        const total = course.slice(0, -1).reduce((n, [ax, az], i) => n + Math.hypot(course[i + 1][0] - ax, course[i + 1][1] - az), 0);
        const won = dist < total;
        sfx(won ? "core" : "success");
        award(won ? 1000 : 400, won ? "Médaille d'or" : "Course terminée");
        banner({ kicker: "DÉFI MELLOULI", title: won ? "MÉDAILLE D'OR !" : "ARRIVÉE !", sub: `${el.toFixed(1)} s${won ? " : plus rapide que le fantôme" : " : le fantôme a gagné, réessayez !"}`, style: "rank" }, 4000);
        if (won) useStore.setState({ confetti: performance.now() }); else r.done = false;
        objective(won ? "Champion ! Le plongeoir vous attend au bout du ponton." : "Parlez de nouveau à Coach Sana pour retenter le défi.");
      } else objective(`Défi Mellouli : bouée ${r.next + 1} / ${TN_BUOYS.length}`);
      tick((n) => n + 1);
    }
  });
  return <>
    {TN_BUOYS.map(([x, z], i) => { const [wx, wz] = W(x, z); return <group key={i} ref={(el) => (buoys.current[i] = el)} position={[wx, 0.15, wz]}>
      <mesh><sphereGeometry args={[0.45, 16, 12]} /><meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={0.6} /></mesh>
      <Billboard position={[0, 1.1, 0]}><Text font={TITLE} fontSize={0.4} color="#fff" outlineWidth={0.03} outlineColor="#f97316">{String(i + 1)}</Text></Billboard>
    </group>; })}
    <group ref={ghost} visible={false}>
      <mesh rotation-x={-1.2}><capsuleGeometry args={[0.22, 1.2, 4, 8]} /><meshBasicMaterial color="#67e8f9" transparent opacity={0.55} /></mesh>
      <Billboard position={[0, 1.1, 0]}><Text font={FONT} fontSize={0.2} color="#67e8f9" outlineWidth={0.02} outlineColor="#0b1020">Fantôme Mellouli</Text></Billboard>
    </group>
  </>;
}

// ── jasmine flowers to pick in the lanes ──
function Jasmine() {
  const refs = useRef([]);
  const [, tick] = useState(0);
  useFrame(({ clock }) => {
    TN_JASMINE.forEach(([x, z], i) => {
      const r = refs.current[i]; if (!r) return;
      r.visible = !tn.jasmine.has(i);
      if (!r.visible) return;
      r.rotation.y = clock.elapsedTime + i;
      if (Math.hypot(playerPos.x - OX - x, playerPos.z - OZ - z) < 1.3) {
        tn.jasmine.add(i); sfx("pickup", { pitch: 1.3 + tn.jasmine.size * 0.05 }); award(40, "Jasmin");
        objective(tn.jasmine.size >= TN_JASMINE.length ? "Tout le jasmin est cueilli : apportez-le à Am Hédi, au café." : `Jasmin cueilli : ${tn.jasmine.size} / ${TN_JASMINE.length}`);
        tick((n) => n + 1);
      }
    });
  });
  return TN_JASMINE.map(([x, z], i) => { const [wx, wz] = W(x, z); return <group key={i} ref={(el) => (refs.current[i] = el)} position={[wx, 1.5, wz]}>
    {Array.from({ length: 5 }, (_, k) => <mesh key={k} position={[Math.sin(k * 1.257) * 0.12, 0, Math.cos(k * 1.257) * 0.12]} rotation={[Math.PI / 2, 0, k * 1.257]}><circleGeometry args={[0.1, 10]} /><meshStandardMaterial color="#fffbeb" emissive="#fef3c7" emissiveIntensity={1.2} side={THREE.DoubleSide} /></mesh>)}
    <mesh><sphereGeometry args={[0.05, 8, 6]} /><meshStandardMaterial color="#fde047" emissive="#fde047" /></mesh>
    <mesh position={[0, -0.5, 0]}><cylinderGeometry args={[0.012, 0.012, 1, 4]} /><meshStandardMaterial color="#4d7c0f" /></mesh>
  </group>; });
}

// ── the village cat: follows you around the lanes, meows when you stop ──
function Cat() {
  const g = useRef(), tail = useRef(), st = useRef({ x: 4, z: -8, meow: 3 });
  useFrame(({ clock }, dt) => {
    const s = st.current, px = playerPos.x - OX, pz = playerPos.z - OZ, d = Math.hypot(px - s.x, pz - s.z);
    if (pz < -1 && d < 14 && d > 1.6) { s.x += (px - s.x) / d * Math.min(d - 1.6, 3.2 * dt); s.z += (pz - s.z) / d * Math.min(d - 1.6, 3.2 * dt); }
    if (d < 2.2 && (s.meow -= dt) < 0) { s.meow = 6 + Math.random() * 6; sfx("tick", { pitch: 2.6, vol: 0.25 }); useStore.getState().showToast("Miaou ! Le chat du village vous a adopté."); }
    if (!g.current) return;
    g.current.position.set(OX + s.x, terrainLocal(s.x, s.z), OZ + s.z);
    g.current.rotation.y = Math.atan2(px - s.x, pz - s.z);
    if (tail.current) tail.current.rotation.x = -0.6 + Math.sin(clock.elapsedTime * 4) * 0.3;
  });
  const fur = <meshStandardMaterial color="#d97706" roughness={1} />;
  return <group ref={g}>
    <mesh position={[0, 0.25, 0]}><capsuleGeometry args={[0.12, 0.35, 4, 8]} />{fur}</mesh>
    <mesh position={[0, 0.25, 0]} rotation-x={Math.PI / 2}><capsuleGeometry args={[0.12, 0.3, 4, 8]} />{fur}</mesh>
    <mesh position={[0, 0.42, 0.26]}><sphereGeometry args={[0.11, 12, 10]} />{fur}</mesh>
    {[-0.06, 0.06].map((x) => <mesh key={x} position={[x, 0.54, 0.26]}><coneGeometry args={[0.035, 0.08, 4]} />{fur}</mesh>)}
    {[-0.04, 0.04].map((x) => <mesh key={`e${x}`} position={[x, 0.44, 0.36]}><sphereGeometry args={[0.018, 6, 4]} /><meshStandardMaterial color="#16a34a" emissive="#16a34a" /></mesh>)}
    <group ref={tail} position={[0, 0.3, -0.25]}><mesh position={[0, 0.15, 0]}><capsuleGeometry args={[0.025, 0.3, 4, 6]} />{fur}</mesh></group>
    {[[-0.07, 0.12], [0.07, 0.12], [-0.07, -0.12], [0.07, -0.12]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, 0.08, z]}><cylinderGeometry args={[0.025, 0.025, 0.16, 6]} />{fur}</mesh>)}
  </group>;
}

function Facts() {
  const seen = useStore((s) => s.career.culture || []);
  return TN_FACTS.map((f) => {
    const [wx, wz] = W(...f.pos), k = KINDS[f.kind], got = seen.includes(`tn:${f.id}`);
    return <group key={f.id} position={[wx, terrainLocal(...f.pos), wz]}>
      <mesh position={[0, 0.6, 0]} castShadow><cylinderGeometry args={[0.45, 0.55, 1.2, 8]} /><meshStandardMaterial color="#f8f6f1" /></mesh>
      <mesh position={[0, 1.25, 0]}><octahedronGeometry args={[0.22, 0]} /><meshStandardMaterial color={k.color} emissive={k.color} emissiveIntensity={got ? 0.4 : 1.8} /></mesh>
      <Billboard position={[0, 2.1, 0]}>
        <Text font={FONT} fontSize={0.15} color={k.color} outlineWidth={0.014} outlineColor="#0b1020">{k.label.toUpperCase()}{got ? "  |  DÉCOUVERT" : ""}</Text>
        <Text font={FONT} position={[0, -0.24, 0]} fontSize={0.18} color="#fff" outlineWidth={0.016} outlineColor="#0b1020" maxWidth={4} textAlign="center">{f.title}</Text>
      </Billboard>
    </group>;
  });
}

function ExitArch() {
  const [wx, wz] = W(0, -40.5);
  return <group position={[wx, 0.6, wz]}>
    <mesh position={[0, 2.2, 0]}><torusGeometry args={[1.5, 0.12, 12, 48, Math.PI]} /><meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2} /></mesh>
    {[-1.5, 1.5].map((x) => <mesh key={x} position={[x, 1.1, 0]}><boxGeometry args={[0.24, 2.2, 0.24]} /><meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.5} /></mesh>)}
    <Billboard position={[0, 4.3, 0]}><Text font={FONT} fontSize={0.22} color="#fff" outlineWidth={0.02} outlineColor="#0b1020">RETOUR AUX ARCHIVES  |  E</Text></Billboard>
  </group>;
}
