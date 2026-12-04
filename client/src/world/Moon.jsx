// Escale: Tranquility Base, 20-21 July 1969. Apollo 11 on the Moon. One-sixth gravity, a black
// sky with the Earth hanging in it, the lunar module Eagle, and things to do: climb down the
// ladder for the first step, plant the flag, deploy the real experiments (seismometer, laser
// retroreflector, solar-wind sheet), collect Moon rocks, long-jump in low gravity, and your
// footprints stay in the dust. Real facts only. Client-only, like the other stopovers.
import { unlockLetter } from "../game/letters.js";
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

const FONT = "/fonts/inter-400.woff", TITLE = "/fonts/orbitron-700.woff";
export const MOON_ORIGIN = [600, 400];
const [OX, OZ] = MOON_ORIGIN;
const W = (x, z) => [OX + x, OZ + z];
const LM = [0, -8]; // lunar module (local)

export const MOON_FACTS = [
  { id: "date", kind: "culture", pos: [-12, 10], title: "20 juillet 1969",
    text: "Le module lunaire Eagle se pose dans la mer de la Tranquillité. Quelques heures plus tard, Neil Armstrong devient le premier humain à marcher sur la Lune, rejoint par Buzz Aldrin. Michael Collins reste en orbite à bord de Columbia." },
  { id: "step", kind: "figure", pos: [12, 10], title: "« Un petit pas pour l'homme »",
    text: "En posant le pied sur la Lune, Armstrong déclare : « That's one small step for man, one giant leap for mankind » (C'est un petit pas pour l'homme, un bond de géant pour l'humanité)." },
  { id: "tv", kind: "mindset", pos: [-18, -16], title: "Le monde entier regarde",
    text: "Les images en noir et blanc sont retransmises en direct à la télévision. On estime qu'environ 600 millions de personnes ont suivi l'événement, l'une des plus grandes audiences de l'histoire." },
  { id: "hamilton", kind: "innovation", pos: [18, -16], title: "Margaret Hamilton et l'alarme 1202",
    text: "Pendant la descente, l'ordinateur de bord déclenche des alarmes 1202 et 1201 : il est surchargé. Le logiciel, conçu au MIT par l'équipe de Margaret Hamilton, sait abandonner les tâches secondaires et garder l'essentiel. L'alunissage continue." },
  { id: "plaque", kind: "mindset", pos: [-4, -14], title: "La plaque d'Eagle",
    text: "Sur une jambe du module, une plaque porte ces mots : « Ici, des hommes de la planète Terre ont posé le pied pour la première fois sur la Lune, juillet 1969 apr. J.-C. Nous sommes venus en paix pour toute l'humanité. »" },
  { id: "laser", kind: "innovation", pos: [0, 22], title: "Un miroir toujours utilisé",
    text: "Le rétroréflecteur laser déposé par Apollo 11 sert encore aujourd'hui : des observatoires y envoient des tirs laser pour mesurer la distance Terre-Lune au centimètre près. La Lune s'éloigne d'environ 3,8 cm par an." }
];
const ROCKS = [[-8, 4], [9, 2], [-14, 18], [16, 20], [5, 28], [-22, 2]];
const EXPERIMENTS = [
  { id: "seismo", pos: [-6, 14], label: "Déployer le sismomètre", done: "Sismomètre en place : il écoutera les « séismes lunaires »." },
  { id: "laser", pos: [4, 16], label: "Déployer le réflecteur laser", done: "Réflecteur en place : la Terre pourra viser ce miroir pendant des décennies." },
  { id: "wind", pos: [10, 6], label: "Dérouler la voile à vent solaire", done: "Voile déployée : elle piège les particules venues du Soleil." }
];

const mo = { stepped: false, flag: false, exp: new Set(), rocks: new Set(), jumpFrom: null, best: 0, foot: [] };
function objective(text) { useStore.setState({ tnObjective: text }); }
function nextObjective() {
  if (!mo.stepped) return objective("Descendez l'échelle du module Eagle et posez le pied sur la Lune (approchez du pied de l'échelle).");
  if (!mo.flag) return objective("Plantez le drapeau près du module (E au cercle blanc). Astuce : la gravité est six fois plus faible, sautez !");
  if (mo.exp.size < 3) return objective(`Déployez les expériences scientifiques (E aux repères bleus) : ${mo.exp.size} / 3`);
  if (mo.rocks.size < ROCKS.length) return objective(`Ramassez des roches lunaires qui brillent : ${mo.rocks.size} / ${ROCKS.length}`);
  objective(`Mission accomplie ! Défi libre : record de saut en longueur ${mo.best.toFixed(1)} m. Retour : E à l'arche.`);
}
// a crater field: sum of bowls, smooth enough to walk
const CRATERS = [[-20, -26, 7, 1.2], [22, 2, 6, 1], [-26, 20, 5, 0.8], [14, 32, 8, 1.4], [30, -24, 5, 0.9], [-6, 40, 6, 1]];
function heightLocal(x, z) {
  let h = 0;
  for (const [cx, cz, r, d] of CRATERS) {
    const q = Math.hypot(x - cx, z - cz) / r;
    if (q < 1) h -= d * (1 - q * q); else if (q < 1.35) h += d * 0.35 * Math.sin((q - 1) / 0.35 * Math.PI);
  }
  return h + Math.sin(x * 0.13) * Math.cos(z * 0.11) * 0.25;
}

export default function Moon() {
  const [, force] = useState(0);
  useEffect(() => {
    Object.assign(mo, { stepped: false, flag: false, exp: new Set(), rocks: new Set(), jumpFrom: null, foot: [] });
    place.terrain = (x, z) => heightLocal(x - OX, z - OZ);
    place.gravity = 1 / 6; place.ceil = 40;
    const box = (cx, cz, w, d, h = Infinity) => { const [x, z] = W(cx, cz); return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h }; };
    place.colliders = [box(0, -50, 120, 2), box(0, 50, 120, 2), box(-50, 0, 2, 120), box(50, 0, 2, 120), box(LM[0], LM[1] - 0.5, 3.2, 3.2)];
    place.targets = (p) => {
      const ts = [];
      const add = (lx, lz, t) => { const [x, z] = W(lx, lz); ts.push({ x, z, ...t }); };
      add(0, 44, { type: "moon", id: "moon-exit", label: "Retour au menu des mondes", act: () => { sfx("portal"); useStore.setState({ escale: false, tnObjective: null }); } });
      if (mo.stepped && !mo.flag) add(4, -3, { type: "moon", id: "moon-flag", label: "Planter le drapeau", act: plantFlag });
      if (mo.flag) EXPERIMENTS.forEach((e) => !mo.exp.has(e.id) && add(...e.pos, { type: "moon", id: `moon-${e.id}`, label: e.label, act: () => deploy(e) }));
      for (const f of MOON_FACTS) add(...f.pos, { type: "moon", id: `moon-f-${f.id}`, label: `Découvrir : ${f.title}`, act: () => openFact(f) });
      let best = null, bd = 2.6;
      for (const t of ts) { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < bd) { bd = d; best = t; } }
      return best;
    };
    nextObjective(); force(1);
    return () => { place.terrain = null; place.gravity = null; place.ceil = null; place.colliders = null; place.targets = null; useStore.setState({ tnObjective: null }); };
  }, []);
  return <group>
    <color attach="background" args={["#000000"]} />
    <Stars radius={110} depth={40} count={4000} factor={6} saturation={0} fade />
    <directionalLight position={[OX - 60, 40, OZ + 30]} intensity={3.2} color="#ffffff" castShadow shadow-mapSize={[1536, 1536]}
      shadow-camera-left={-50} shadow-camera-right={50} shadow-camera-top={50} shadow-camera-bottom={-50} shadow-camera-far={160} target-position={[OX, 0, OZ]} />
    <hemisphereLight args={["#1e293b", "#3f3f46", 0.25]} />
    <Ground />
    <Earth />
    <Eagle />
    <Flag />
    <Experiments />
    <Rocks />
    <Footprints />
    <Progress />
    <Facts />
    <ExitArch />
  </group>;
}

function openFact(f) {
  document.exitPointerLock?.();
  useStore.setState({ tnFact: f });
  const s = useStore.getState(), key = `moon:${f.id}`;
  if (!(s.career.culture || []).includes(key)) {
    const career = { ...s.career, culture: [...(s.career.culture || []), key] };
    useStore.setState({ career });
    try { localStorage.setItem("a2046:career:v1", JSON.stringify(career)); } catch { /* private mode */ }
    sfx("revive"); award(150, "Découverte");
  } else sfx("click");
}
function plantFlag() {
  mo.flag = true; sfx("land", { force: 1 }); sfx("success"); award(400, "Drapeau planté");
  unlockLetter("moon"); banner({ kicker: "21 JUILLET 1969", title: "LE DRAPEAU EST PLANTÉ", sub: "Une tige horizontale le garde déployé : il n'y a pas de vent sur la Lune.", style: "rank" }, 3500);
  nextObjective();
}
function deploy(e) {
  mo.exp.add(e.id); sfx("pickup"); award(200, "Expérience déployée");
  useStore.getState().showToast(e.done);
  if (mo.exp.size === 3) { sfx("success"); banner({ kicker: "PAQUET SCIENTIFIQUE", title: "EXPÉRIENCES EN PLACE", sub: "La science continue après le départ des astronautes.", style: "rank" }, 3000); }
  nextObjective();
}

function Ground() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(120, 120, 120, 120); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = heightLocal(x, z); pos.setY(i, y);
      c.set("#8a8a8a").offsetHSL(0, 0, y * 0.04 + (Math.random() - 0.5) * 0.06); col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  }, []);
  return <>
    <mesh geometry={geo} position={[OX, 0, OZ]} receiveShadow><meshStandardMaterial vertexColors roughness={1} /></mesh>
    {/* the horizon is close on the Moon: a dark ring of distant ground */}
    <mesh rotation-x={-Math.PI / 2} position={[OX, -0.6, OZ]}><ringGeometry args={[58, 400, 48]} /><meshStandardMaterial color="#4b4b4b" roughness={1} /></mesh>
  </>;
}

function Earth() {
  const ref = useRef();
  const tex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#1d4ed8"; g.fillRect(0, 0, 256, 128);
    g.fillStyle = "#3f8f3a"; for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(Math.random() * 256, 20 + Math.random() * 88, 6 + Math.random() * 18, 4 + Math.random() * 10, Math.random(), 0, 7); g.fill(); }
    g.fillStyle = "rgba(255,255,255,.75)"; for (let i = 0; i < 60; i++) { g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 128, 4 + Math.random() * 16, 2 + Math.random() * 4, 0, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * 0.02; });
  return <mesh ref={ref} position={[OX + 40, 55, OZ - 110]}><sphereGeometry args={[10, 48, 32]} /><meshStandardMaterial fog={false} map={tex} emissive="#1e3a8a" emissiveIntensity={0.25} roughness={0.7} /></mesh>;
}

function Eagle() {
  const [x, z] = W(...LM), y = heightLocal(...LM);
  const gold = <meshStandardMaterial color="#d4a017" metalness={0.9} roughness={0.35} />;
  return <group position={[x, y, z]}>
    {/* descent stage: gold foil octagon on four legs */}
    <mesh position={[0, 1.6, 0]} castShadow><cylinderGeometry args={[1.6, 1.6, 1.3, 8]} />{gold}</mesh>
    {[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => <group key={`${a}${b}`}>
      <mesh position={[a * 1.9, 0.9, b * 1.9]} rotation={[b * 0.45, 0, -a * 0.45]}><cylinderGeometry args={[0.06, 0.06, 2.2, 6]} /><meshStandardMaterial color="#9ca3af" metalness={0.8} /></mesh>
      <mesh position={[a * 2.4, 0.05, b * 2.4]}><cylinderGeometry args={[0.35, 0.35, 0.08, 16]} /><meshStandardMaterial color="#d1d5db" metalness={0.7} /></mesh>
    </group>)}
    {/* ascent stage: angular grey cabin */}
    <mesh position={[0, 3.1, 0]} castShadow><dodecahedronGeometry args={[1.35, 0]} /><meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.5} flatShading /></mesh>
    <mesh position={[0.5, 3.2, 1.1]}><boxGeometry args={[0.5, 0.4, 0.05]} /><meshStandardMaterial color="#111827" /></mesh>
    {/* the ladder down the front leg, and the plaque */}
    <group position={[0, 0, 2]}>{Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[0, 0.3 + i * 0.3, 0.1 - i * 0.05]}><boxGeometry args={[0.6, 0.04, 0.04]} /><meshStandardMaterial color="#9ca3af" metalness={0.8} /></mesh>)}</group>
    <mesh position={[0, 1.2, 2.15]}><boxGeometry args={[0.5, 0.3, 0.02]} /><meshStandardMaterial color="#e5e7eb" metalness={1} roughness={0.2} /></mesh>
    <Billboard position={[0, 5, 0]}><Text font={TITLE} fontSize={0.4} color="#fff" outlineWidth={0.03} outlineColor="#0b1020">EAGLE</Text></Billboard>
  </group>;
}

function Flag() {
  const [x, z] = W(4, -3), y = heightLocal(4, -3), ref = useRef();
  useFrame(() => { if (ref.current) ref.current.visible = mo.flag; });
  return <group position={[x, y, z]}>
    <mesh position={[0, 0.02, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[0.8, 0.95, 32]} /><meshBasicMaterial color="#fff" /></mesh>
    <group ref={ref} visible={false}>
      <mesh position={[0, 1.2, 0]}><cylinderGeometry args={[0.025, 0.025, 2.4, 6]} /><meshStandardMaterial color="#e5e7eb" metalness={0.8} /></mesh>
      <mesh position={[0.6, 2.35, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.015, 0.015, 1.2, 6]} /><meshStandardMaterial color="#e5e7eb" /></mesh>
      {/* stripes and canton, slightly rumpled (no wind) */}
      {Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[0.6, 2.3 - i * 0.11, 0.004 * (i % 2)]}><planeGeometry args={[1.2, 0.11]} /><meshStandardMaterial color={i % 2 ? "#f8fafc" : "#b91c1c"} side={THREE.DoubleSide} /></mesh>)}
      <mesh position={[0.25, 2.14, 0.01]}><planeGeometry args={[0.5, 0.42]} /><meshStandardMaterial color="#1e3a8a" side={THREE.DoubleSide} /></mesh>
    </group>
  </group>;
}

function Experiments() {
  const refs = useRef([]);
  useFrame(({ clock }) => EXPERIMENTS.forEach((e, i) => {
    const g = refs.current[i]; if (!g) return;
    const done = mo.exp.has(e.id);
    g.children[0].visible = mo.flag && !done; g.children[1].visible = done;
    g.children[0].scale.setScalar(1 + Math.sin(clock.elapsedTime * 4) * 0.08);
  }));
  return EXPERIMENTS.map((e, i) => { const [x, z] = W(...e.pos); return <group key={e.id} ref={(el) => (refs.current[i] = el)} position={[x, heightLocal(...e.pos), z]}>
    <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[0.7, 0.9, 32]} /><meshBasicMaterial color="#38bdf8" /></mesh>
    <group visible={false}>
      {e.id === "seismo" && <><mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.25, 0.3, 0.6, 8]} /><meshStandardMaterial color="#d4a017" metalness={0.8} /></mesh>{[-1, 1].map((s) => <mesh key={s} position={[s * 0.7, 0.35, 0]}><boxGeometry args={[0.8, 0.02, 0.5]} /><meshStandardMaterial color="#1e3a8a" metalness={0.5} /></mesh>)}</>}
      {e.id === "laser" && <mesh position={[0, 0.4, 0]} rotation-x={-0.6}><boxGeometry args={[0.6, 0.6, 0.12]} /><meshStandardMaterial color="#94a3b8" metalness={1} roughness={0.1} /></mesh>}
      {e.id === "wind" && <><mesh position={[0, 0.7, 0]}><cylinderGeometry args={[0.02, 0.02, 1.4, 6]} /><meshStandardMaterial color="#e5e7eb" /></mesh><mesh position={[0, 0.9, 0.02]}><planeGeometry args={[0.35, 1.1]} /><meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} side={THREE.DoubleSide} /></mesh></>}
    </group>
    <Billboard position={[0, 1.8, 0]}><Text font={FONT} fontSize={0.16} color="#7dd3fc" outlineWidth={0.014} outlineColor="#0b1020">{e.label.toUpperCase()}</Text></Billboard>
  </group>; });
}

function Rocks() {
  const refs = useRef([]);
  useFrame(({ clock }) => ROCKS.forEach(([x, z], i) => {
    const r = refs.current[i]; if (!r) return;
    r.visible = mo.stepped && !mo.rocks.has(i);
    if (!r.visible) return;
    r.rotation.y = clock.elapsedTime * 0.6 + i;
    if (Math.hypot(playerPos.x - OX - x, playerPos.z - OZ - z) < 1.4) {
      mo.rocks.add(i); sfx("pickup", { pitch: 1 + mo.rocks.size * 0.08 }); award(100, "Roche lunaire");
      if (mo.rocks.size === ROCKS.length) { sfx("success"); banner({ kicker: "ÉCHANTILLONS", title: "ROCHES COLLECTÉES", sub: "Apollo 11 a rapporté environ 21,5 kg de roches et de poussière lunaires.", style: "rank" }, 3500); }
      nextObjective();
    }
  }));
  return ROCKS.map(([x, z], i) => <mesh key={i} ref={(el) => (refs.current[i] = el)} position={[OX + x, heightLocal(x, z) + 0.25, OZ + z]} visible={false} castShadow>
    <dodecahedronGeometry args={[0.25, 0]} /><meshStandardMaterial color="#a8a29e" emissive="#fde68a" emissiveIntensity={0.5} flatShading />
  </mesh>);
}

// boot prints in the dust where you walk (persist for the visit), first step, long jump
const MAX_PRINTS = 400;
function Footprints() {
  const ref = useRef(), last = useRef(null), count = useRef(0), side = useRef(1), air = useRef(false);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const lx = playerPos.x - OX, lz = playerPos.z - OZ, ground = heightLocal(lx, lz), py = playerPos.y ?? 0;
    const onGround = py <= ground + 0.05;
    // first step: once the player stands near the foot of the ladder
    if (!mo.stepped && Math.hypot(lx - LM[0], lz - (LM[1] + 3)) < 2.2 && onGround) {
      mo.stepped = true; sfx("land", { force: 1 }); award(500, "Premier pas");
      banner({ kicker: "21 JUILLET 1969, 2 H 56 UTC", title: "UN PETIT PAS...", sub: "« ...un bond de géant pour l'humanité. » (Neil Armstrong)", style: "rank" }, 4500);
      nextObjective();
    }
    // long-jump distance in low gravity
    if (!onGround && !air.current) { air.current = true; mo.jumpFrom = [lx, lz]; }
    if (onGround && air.current) {
      air.current = false;
      const d = mo.jumpFrom ? Math.hypot(lx - mo.jumpFrom[0], lz - mo.jumpFrom[1]) : 0;
      if (d > 3 && d > mo.best + 0.2) { mo.best = d; useStore.getState().showToast(`Record de saut lunaire : ${d.toFixed(1)} m`); award(Math.round(d * 10), "Bond lunaire"); }
    }
    if (!onGround || !ref.current) return;
    if (last.current && Math.hypot(lx - last.current[0], lz - last.current[1]) < 0.8) return;
    const yaw = place.yaw ?? 0;
    side.current *= -1;
    const ox = Math.cos(yaw) * 0.14 * side.current, oz = -Math.sin(yaw) * 0.14 * side.current;
    dummy.position.set(playerPos.x + ox, ground + 0.02, playerPos.z + oz);
    dummy.rotation.set(-Math.PI / 2, 0, yaw);
    dummy.updateMatrix();
    ref.current.setMatrixAt(count.current % MAX_PRINTS, dummy.matrix);
    ref.current.count = Math.min(MAX_PRINTS, ++count.current);
    ref.current.instanceMatrix.needsUpdate = true;
    last.current = [lx, lz];
  });
  return <instancedMesh ref={ref} args={[null, null, MAX_PRINTS]} count={0}>
    <planeGeometry args={[0.16, 0.32]} /><meshStandardMaterial color="#3f3f46" transparent opacity={0.7} depthWrite={false} />
  </instancedMesh>;
}

function Progress() { return null; }

function Facts() {
  const seen = useStore((s) => s.career.culture || []);
  return MOON_FACTS.map((f) => {
    const [wx, wz] = W(...f.pos), k = KINDS[f.kind], got = seen.includes(`moon:${f.id}`);
    return <group key={f.id} position={[wx, heightLocal(...f.pos), wz]}>
      <mesh position={[0, 0.6, 0]} castShadow><cylinderGeometry args={[0.45, 0.55, 1.2, 8]} /><meshStandardMaterial color="#e5e7eb" metalness={0.6} roughness={0.3} /></mesh>
      <mesh position={[0, 1.25, 0]}><octahedronGeometry args={[0.22, 0]} /><meshStandardMaterial color={k.color} emissive={k.color} emissiveIntensity={got ? 0.4 : 1.8} /></mesh>
      <Billboard position={[0, 2.1, 0]}>
        <Text font={FONT} fontSize={0.15} color={k.color} outlineWidth={0.014} outlineColor="#0b1020">{k.label.toUpperCase()}{got ? "  |  DÉCOUVERT" : ""}</Text>
        <Text font={FONT} position={[0, -0.24, 0]} fontSize={0.18} color="#fff" outlineWidth={0.016} outlineColor="#0b1020" maxWidth={4} textAlign="center">{f.title}</Text>
      </Billboard>
    </group>;
  });
}

function ExitArch() {
  const [x, z] = W(0, 44);
  return <group position={[x, heightLocal(0, 44), z]}>
    <mesh position={[0, 2.2, 0]}><torusGeometry args={[1.5, 0.12, 12, 48, Math.PI]} /><meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2} /></mesh>
    {[-1.5, 1.5].map((dx) => <mesh key={dx} position={[dx, 1.1, 0]}><boxGeometry args={[0.24, 2.2, 0.24]} /><meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.5} /></mesh>)}
    <Billboard position={[0, 4.3, 0]}><Text font={FONT} fontSize={0.22} color="#fff" outlineWidth={0.02} outlineColor="#0b1020">RETOUR AU MENU  |  E</Text></Billboard>
  </group>;
}
