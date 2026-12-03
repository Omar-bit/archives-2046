// The Grande Frise 2006 -> 2026: a night avenue of light with one station per year. Walk forward
// through time, open the real facts (E), and two hands-on moments:
//  2019  the first image of a black hole: switch on the four radiotelescopes of the EHT network
//  2020  Covid-19 lockdown: deliver groceries to neighbours while keeping your distance, then 8 pm
// Client-only, like the other stopovers.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Stars, Text } from "@react-three/drei";
import * as THREE from "three";
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { award, banner } from "../game/progress.js";
import { playerPos } from "./targets.js";
import { place } from "./place.js";
import { KINDS } from "../game/eraCulture.js";
import { TIMELINE, TIMELINE_FACTS } from "../game/timeline.js";

const FONT = "/fonts/inter-400.woff", TITLE = "/fonts/orbitron-700.woff";
export const TL_ORIGIN = [900, 400];
const [OX, OZ] = TL_ORIGIN;
const W = (x, z) => [OX + x, OZ + z];
const zOf = (year) => 60 - (year - 2006) * 6;
const sideOf = (year) => (year % 2 ? 1 : -1);
// each fact pedestal: around its year station
const FACT_SPOTS = TIMELINE.flatMap((y) => y.facts.map((f, i) => ({ ...f, year: y.year, pos: [sideOf(y.year) * (4.2 + i * 1.7), zOf(y.year) + (i % 2 ? 1.4 : -1.4)] })));

const Z20 = zOf(2020), Z19 = zOf(2019);
const DISHES = [[-9, Z19 + 2], [-9, Z19 - 2], [-12, Z19 + 2], [-12, Z19 - 2]];
const DOORS = [[11, Z20 - 2], [11, Z20 + 2], [11, Z20 - 6], [11, Z20 + 6]];
const BAGS_AT = [6.5, Z20];

const tl = { dishes: new Set(), covid: "idle", carry: false, delivered: new Set(), warn: 0, close: 0 };
function objective(text) { useStore.setState({ tnObjective: text }); }
function seenCount() { const c = useStore.getState().career.culture || []; return c.filter((k) => k.startsWith("tl:")).length; }
function nextObjective() {
  const n = seenCount();
  objective(`Avancez dans le temps, de 2006 à 2026. Approchez des piliers lumineux et appuyez sur E (${n} / ${TIMELINE_FACTS} découverts). Moments à vivre : 2019 et 2020.`);
}

export default function Timeline() {
  useEffect(() => {
    Object.assign(tl, { dishes: new Set(), covid: "idle", carry: false, delivered: new Set(), warn: 0, close: 0 });
    const box = (cx, cz, w, d, h = Infinity) => { const [x, z] = W(cx, cz); return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h }; };
    place.colliders = [box(-15, 0, 2, 160), box(15, 0, 2, 160), box(0, 78, 32, 2), box(0, -72, 32, 2), ...DOORS.map(([x, z]) => box(x + 1.4, z, 1.6, 3.4))];
    place.targets = (p) => {
      const ts = [];
      const add = (lx, lz, t) => { const [x, z] = W(lx, lz); ts.push({ x, z, ...t }); };
      add(0, 74, { type: "tl", id: "tl-exit", label: "Revenir aux Archives", act: () => { sfx("portal"); useStore.setState({ escale: false, tnObjective: null }); } });
      for (const f of FACT_SPOTS) add(...f.pos, { type: "tl", id: `tl-f-${f.id}`, label: `${f.year} : ${f.title}`, act: () => openFact(f) });
      DISHES.forEach((d, i) => !tl.dishes.has(i) && add(...d, { type: "tl", id: `tl-dish-${i}`, label: "Allumer ce radiotélescope", act: () => dish(i) }));
      if (tl.covid !== "done") add(...BAGS_AT, { type: "tl", id: "tl-bags", label: tl.covid === "idle" ? "2020 : aider les voisins confinés" : "Prendre un sac de courses", act: takeBag });
      DOORS.forEach((d, i) => tl.carry && !tl.delivered.has(i) && add(d[0] - 0.4, d[1], { type: "tl", id: `tl-door-${i}`, label: "Déposer les courses devant la porte", act: () => deliver(i) }));
      let best = null, bd = 1.9;
      for (const t of ts) { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < bd) { bd = d; best = t; } }
      return best;
    };
    nextObjective();
    return () => { place.colliders = null; place.targets = null; useStore.setState({ tnObjective: null }); };
  }, []);
  return <group>
    <color attach="background" args={["#060914"]} />
    <Stars radius={110} depth={40} count={2500} factor={5} saturation={0} fade />
    <hemisphereLight args={["#93c5fd", "#0f172a", 0.6]} />
    <directionalLight position={[OX + 20, 40, OZ + 30]} intensity={1.2} color="#e0e7ff" />
    <Avenue />
    {TIMELINE.map((y) => <Station key={y.year} y={y} />)}
    <Facts />
    <Eht />
    <Covid />
    <Billboard position={[OX, 3.6, OZ + 74]}><Text font={FONT} fontSize={0.24} color="#fff" outlineWidth={0.02} outlineColor="#0b1020">RETOUR AUX ARCHIVES  |  E</Text></Billboard>
  </group>;
}

function openFact(f) {
  document.exitPointerLock?.();
  useStore.setState({ tnFact: { ...f, title: `${f.year} : ${f.title}` } });
  const s = useStore.getState(), key = `tl:${f.id}`;
  if (!(s.career.culture || []).includes(key)) {
    const career = { ...s.career, culture: [...(s.career.culture || []), key] };
    useStore.setState({ career });
    try { localStorage.setItem("a2046:career:v1", JSON.stringify(career)); } catch { /* private mode */ }
    sfx("revive"); award(120, "Archive");
    if (seenCount() === TIMELINE_FACTS) banner({ kicker: "2006 - 2026", title: "TOUTE LA FRISE", sub: "Vingt ans d'histoire sauvés. La suite (2027 - 2046) : à vous de sauver le monde.", style: "rank" }, 4500);
  } else sfx("click");
  nextObjective();
}

function dish(i) {
  tl.dishes.add(i); sfx("tick", { pitch: 1 + tl.dishes.size * 0.15 }); award(80, "Radiotélescope");
  if (tl.dishes.size === DISHES.length) {
    sfx("core"); award(500, "Image d'un trou noir");
    banner({ kicker: "10 AVRIL 2019", title: "PREMIÈRE IMAGE D'UN TROU NOIR", sub: "Des télescopes du monde entier synchronisés forment un « télescope » de la taille de la Terre.", style: "rank" }, 4500);
  } else useStore.getState().showToast(`Radiotélescopes synchronisés : ${tl.dishes.size} / 4`);
}
function takeBag() {
  if (tl.covid === "idle") {
    tl.covid = "on";
    useStore.getState().say("Mars 2020, confinement. Vos voisins âgés ne doivent pas sortir. Apportez-leur leurs courses, porte par porte, en gardant vos distances avec les passants !", "2020", null, { source: "script" });
    objective("Covid-19 : prenez un sac (E), déposez-le devant une porte (E). Évitez de frôler les passants. 0 / 4");
  }
  if (tl.carry) return useStore.getState().showToast("Vous portez déjà un sac.");
  tl.carry = true; sfx("pickup");
}
function deliver(i) {
  tl.carry = false; tl.delivered.add(i); sfx("success"); award(120, "Courses livrées");
  if (tl.delivered.size === DOORS.length) {
    tl.covid = "done";
    const clean = tl.close === 0;
    award(clean ? 600 : 300, clean ? "Distances respectées" : "Solidarité");
    banner({ kicker: "PRINTEMPS 2020", title: "20 H : TOUT LE MONDE APPLAUDIT", sub: clean ? "Livraisons faites sans frôler personne. Merci pour eux !" : "Livraisons faites. Pensez aux distances : elles protègent les plus fragiles.", style: "rank" }, 4500);
    let k = 0; const clap = setInterval(() => { sfx("tick", { pitch: 1.6 + Math.random() * 0.8, vol: 0.5 }); if (++k > 24) clearInterval(clap); }, 90);
    nextObjective();
  } else objective(`Covid-19 : prenez un autre sac (E au chariot) et livrez la porte suivante. ${tl.delivered.size} / 4`);
}

function Avenue() {
  return <>
    <mesh rotation-x={-Math.PI / 2} position={[OX, 0, OZ]} receiveShadow><planeGeometry args={[30, 152]} /><meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.4} /></mesh>
    <mesh rotation-x={-Math.PI / 2} position={[OX, 0.01, OZ]}><planeGeometry args={[0.25, 140]} /><meshBasicMaterial color="#22d3ee" /></mesh>
    {[-14, 14].map((x) => <mesh key={x} position={[OX + x, 1.5, OZ]}><boxGeometry args={[0.3, 3, 150]} /><meshStandardMaterial color="#1e293b" emissive="#0e7490" emissiveIntensity={0.25} /></mesh>)}
    <Billboard position={[OX, 6, OZ + 66]}><Text font={TITLE} fontSize={1} color="#fff" outlineWidth={0.04} outlineColor="#0e7490">LA GRANDE FRISE  2006 - 2026</Text></Billboard>
  </>;
}

function Emblem({ icon, color }) {
  const m = <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} />;
  switch (icon) {
    case "virus": return <group><mesh>{<sphereGeometry args={[0.45, 16, 12]} />}{m}</mesh>{Array.from({ length: 12 }, (_, i) => { const a = i * 2.4, b = Math.acos(1 - 2 * (i + 0.5) / 12); return <mesh key={i} position={[Math.sin(b) * Math.cos(a) * 0.55, Math.cos(b) * 0.55, Math.sin(b) * Math.sin(a) * 0.55]}><sphereGeometry args={[0.08, 6, 4]} />{m}</mesh>; })}</group>;
    case "blackhole": return <group><mesh rotation-x={Math.PI / 2}><torusGeometry args={[0.45, 0.12, 12, 32]} /><meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={2} /></mesh><mesh><sphereGeometry args={[0.3, 16, 12]} /><meshBasicMaterial color="#000" /></mesh></group>;
    case "phone": return <mesh><boxGeometry args={[0.4, 0.75, 0.06]} />{m}</mesh>;
    case "planet": case "comet": return <mesh><sphereGeometry args={[0.4, 20, 14]} />{m}</mesh>;
    case "rings": return <group>{[-0.5, 0, 0.5].map((x) => <mesh key={x} position={[x, 0, 0]}><torusGeometry args={[0.22, 0.04, 8, 24]} />{m}</mesh>)}</group>;
    case "flag": return <group><mesh><planeGeometry args={[0.9, 0.6]} /><meshStandardMaterial color="#e70013" side={THREE.DoubleSide} /></mesh><mesh position={[0, 0, 0.01]}><circleGeometry args={[0.15, 24]} /><meshStandardMaterial color="#fff" /></mesh></group>;
    default: return <mesh><icosahedronGeometry args={[0.42, 0]} />{m}</mesh>;
  }
}

function Station({ y }) {
  const g = useRef();
  const z = zOf(y.year), s = sideOf(y.year);
  useFrame(({ clock }) => { if (g.current) { g.current.rotation.y = clock.elapsedTime * 0.5; g.current.position.y = 3.4 + Math.sin(clock.elapsedTime + y.year) * 0.12; } });
  return <group position={[OX, 0, OZ + z]}>
    {/* year written on the floor across the avenue, and a light gate */}
    <Text font={TITLE} position={[0, 0.03, 0]} rotation-x={-Math.PI / 2} fontSize={1.3} color={y.color} fillOpacity={0.85}>{String(y.year)}</Text>
    {[-1, 1].map((k) => <mesh key={k} position={[k * 2.6, 1.6, 0]}><boxGeometry args={[0.12, 3.2, 0.12]} /><meshStandardMaterial color={y.color} emissive={y.color} emissiveIntensity={1.4} /></mesh>)}
    <mesh position={[0, 3.2, 0]}><boxGeometry args={[5.3, 0.12, 0.12]} /><meshStandardMaterial color={y.color} emissive={y.color} emissiveIntensity={1.4} /></mesh>
    <group ref={g} position={[s * 2.6, 3.4, 0]}><Emblem icon={y.icon} color={y.color} /></group>
  </group>;
}

function Facts() {
  const seen = useStore((s) => s.career.culture || []);
  return FACT_SPOTS.map((f) => {
    const [wx, wz] = W(...f.pos), k = KINDS[f.kind], got = seen.includes(`tl:${f.id}`);
    return <group key={f.id} position={[wx, 0, wz]}>
      <mesh position={[0, 0.55, 0]}><cylinderGeometry args={[0.32, 0.4, 1.1, 8]} /><meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.4} /></mesh>
      <mesh position={[0, 1.2, 0]}><octahedronGeometry args={[0.18, 0]} /><meshStandardMaterial color={k.color} emissive={k.color} emissiveIntensity={got ? 0.4 : 1.8} /></mesh>
      <Billboard position={[0, 1.85, 0]}>
        <Text font={FONT} fontSize={0.13} color={k.color} outlineWidth={0.012} outlineColor="#0b1020">{k.label.toUpperCase()}{got ? "  |  DÉCOUVERT" : ""}</Text>
        <Text font={FONT} position={[0, -0.21, 0]} fontSize={0.16} color="#fff" outlineWidth={0.014} outlineColor="#0b1020" maxWidth={3} textAlign="center">{f.title}</Text>
      </Billboard>
    </group>;
  });
}

// 2019: four dishes (the planet-wide EHT network); the black hole image lights up when all are on
function Eht() {
  const ring = useRef(), dishes = useRef([]);
  useFrame(({ clock }) => {
    DISHES.forEach((_, i) => { const d = dishes.current[i]; if (d) d.children[1].material.emissiveIntensity = tl.dishes.has(i) ? 2 : 0.1; });
    if (ring.current) { ring.current.visible = tl.dishes.size === DISHES.length; ring.current.rotation.z = clock.elapsedTime * 0.3; }
  });
  const [cx, cz] = W(-10.5, Z19);
  return <>
    {DISHES.map(([x, z], i) => { const [wx, wz] = W(x, z); return <group key={i} ref={(el) => (dishes.current[i] = el)} position={[wx, 0, wz]}>
      <mesh position={[0, 0.7, 0]}><cylinderGeometry args={[0.08, 0.12, 1.4, 6]} /><meshStandardMaterial color="#cbd5e1" /></mesh>
      <mesh position={[0, 1.5, 0]} rotation-x={-0.8}><sphereGeometry args={[0.7, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3]} /><meshStandardMaterial color="#e2e8f0" emissive="#22d3ee" emissiveIntensity={0.1} side={THREE.DoubleSide} /></mesh>
    </group>; })}
    <group position={[cx, 4.6, cz]}>
      <group ref={ring} visible={false}>
        <mesh><torusGeometry args={[1, 0.35, 16, 48]} /><meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={3} /></mesh>
        <mesh><circleGeometry args={[0.7, 32]} /><meshBasicMaterial color="#000" side={THREE.DoubleSide} /></mesh>
      </group>
      <Billboard position={[0, -1.6, 0]}><Text font={FONT} fontSize={0.16} color="#fdba74" outlineWidth={0.014} outlineColor="#0b1020">EVENT HORIZON TELESCOPE  |  ALLUMEZ LES 4 ANTENNES</Text></Billboard>
    </group>
  </>;
}

// 2020: a grocery trolley, four doors with balconies, three passers-by to keep away from
function Covid() {
  const walkers = useRef([]), bag = useRef(), sig = useRef(""), [, tick] = useState(0);
  const paths = useMemo(() => [[2, Z20 - 8, Z20 + 8, 0.9], [8, Z20 + 6, Z20 - 6, 1.1], [5, Z20 - 4, Z20 + 7, 0.7]], []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, px = playerPos.x - OX, pz = playerPos.z - OZ;
    let near = false;
    paths.forEach(([x, a, b, sp], i) => {
      const w = walkers.current[i]; if (!w) return;
      const k = (Math.sin(t * sp * 0.4 + i) + 1) / 2, z = a + (b - a) * k, xx = x + Math.sin(t * 0.7 + i) * 1.2;
      w.position.set(OX + xx, 0, OZ + z);
      w.visible = tl.covid === "on";
      if (tl.covid === "on" && Math.hypot(px - xx, pz - z) < 1.5) near = true;
      w.children[1].material.color.set(tl.covid === "on" && Math.hypot(px - xx, pz - z) < 1.5 ? "#ef4444" : "#64748b");
    });
    tl.warn -= dt;
    if (near && tl.warn < 0) { tl.warn = 2.5; tl.close++; sfx("click"); useStore.getState().showToast("Trop près ! Gardez 1 mètre et demi de distance."); }
    if (bag.current) { bag.current.visible = tl.carry; bag.current.position.set(playerPos.x, 1.1, playerPos.z); }
    const now = `${tl.covid}${tl.carry}${tl.delivered.size}`;
    if (now !== sig.current) { sig.current = now; tick((n) => n + 1); }
  });
  const [bx, bz] = W(...BAGS_AT);
  return <>
    {/* trolley of grocery bags */}
    <group position={[bx, 0, bz]}>
      <mesh position={[0, 0.5, 0]}><boxGeometry args={[0.9, 0.6, 0.6]} /><meshStandardMaterial color="#94a3b8" metalness={0.6} wireframe /></mesh>
      {[-0.2, 0.2].map((x) => <mesh key={x} position={[x, 0.75, 0]}><boxGeometry args={[0.3, 0.35, 0.25]} /><meshStandardMaterial color="#d97706" /></mesh>)}
      <Billboard position={[0, 1.8, 0]}><Text font={FONT} fontSize={0.16} color="#fda4af" outlineWidth={0.014} outlineColor="#0b1020">{tl.covid === "done" ? "MERCI !" : "2020 : COURSES POUR LES VOISINS  |  E"}</Text></Billboard>
    </group>
    {DOORS.map(([x, z], i) => { const [wx, wz] = W(x, z), done = tl.delivered.has(i); return <group key={i} position={[wx, 0, wz]}>
      <mesh position={[1.4, 2, 0]}><boxGeometry args={[1.6, 4, 3.4]} /><meshStandardMaterial color="#334155" /></mesh>
      <mesh position={[0.58, 1, 0]}><boxGeometry args={[0.05, 2, 1]} /><meshStandardMaterial color={done ? "#22c55e" : tl.carry ? "#fbbf24" : "#7c2d12"} emissive={tl.carry && !done ? "#fbbf24" : "#000"} emissiveIntensity={0.6} /></mesh>
      <mesh position={[0.5, 3.1, 0]}><boxGeometry args={[0.2, 0.08, 1.4]} /><meshStandardMaterial color="#e2e8f0" /></mesh>
      {done && <mesh position={[0.3, 0.2, 0.3]}><boxGeometry args={[0.3, 0.35, 0.25]} /><meshStandardMaterial color="#d97706" /></mesh>}
    </group>; })}
    {paths.map((_, i) => <group key={i} ref={(el) => (walkers.current[i] = el)} visible={false}>
      <mesh position={[0, 1.2, 0]}><capsuleGeometry args={[0.22, 0.9, 4, 8]} /><meshStandardMaterial color="#475569" /></mesh>
      <mesh position={[0, 0.02, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[1.35, 1.5, 32]} /><meshBasicMaterial color="#64748b" transparent opacity={0.7} /></mesh>
      <mesh position={[0, 1.78, 0.17]}><boxGeometry args={[0.22, 0.12, 0.05]} /><meshStandardMaterial color="#e0f2fe" /></mesh>
    </group>)}
    <mesh ref={bag} visible={false}><boxGeometry args={[0.3, 0.35, 0.25]} /><meshStandardMaterial color="#d97706" /></mesh>
  </>;
}
