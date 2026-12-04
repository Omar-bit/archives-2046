// Enterable houses. A level registers its doors (registerDoor); pressing E at a door moves you into
// that house's room, built far from the street in the same scene (so physics, camera collision and
// lighting just work), and the host starts talking. E at the door inside brings you back out.
import { Suspense, useEffect, useMemo } from "react";
import { Billboard, Text } from "@react-three/drei";
import * as THREE from "three";
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { award } from "../game/progress.js";
import { input } from "../state/input.js";
import { place } from "./place.js";
import { INTERIORS, ROOM } from "../game/interiors.js";
import { Model, ModelBoundary, FallbackPerson } from "./Expedition.jsx";
import { npcIdOf } from "../ui/npcId.js";
import { KINDS } from "../game/eraCulture.js";

const FONT = "/fonts/inter-400.woff";
const doors = new Map(); // key -> { key, x, z, center: [x, z], floor, out: [x, z], outYaw }
export const interiorsRev = { v: 0 };

export function registerDoor(d) {
  doors.set(d.key, d); interiorsRev.v++;
  return () => {
    doors.delete(d.key); interiorsRev.v++;
    if (useStore.getState().interior?.key === d.key) { useStore.setState({ interior: null }); place.ceil = null; }
  };
}

const T = (lx, lz, d) => [d.center[0] + lx, d.center[1] + lz];
const SPAWN_Z = ROOM.d / 2 - 1.6, EXIT_Z = ROOM.d / 2 - 0.5;

// walls (and furniture) of every registered room, for the player's collision and camera
export function interiorColliders() {
  const out = [];
  for (const d of doors.values()) {
    const [cx, cz] = d.center, hw = ROOM.w / 2, hd = ROOM.d / 2, t = 0.6;
    out.push({ minX: cx - hw - t, maxX: cx - hw, minZ: cz - hd - t, maxZ: cz + hd + t, h: Infinity },
      { minX: cx + hw, maxX: cx + hw + t, minZ: cz - hd - t, maxZ: cz + hd + t, h: Infinity },
      { minX: cx - hw - t, maxX: cx + hw + t, minZ: cz - hd - t, maxZ: cz - hd, h: Infinity },
      { minX: cx - hw - t, maxX: cx + hw + t, minZ: cz + hd, maxZ: cz + hd + t, h: Infinity });
    for (const it of INTERIORS[d.key].items) {
      const [x, z] = T(it.pos[0], it.pos[1], d);
      out.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5, h: d.floor + 1.0 });
    }
  }
  return out;
}

function enter(d) {
  const def = INTERIORS[d.key];
  document.exitPointerLock?.();
  sfx("door");
  useStore.setState({ interior: { key: d.key } });
  place.ceil = d.floor + ROOM.h - 0.3;
  input.respawnAt = T(0, SPAWN_Z, d); input.respawnYaw = 0; input.respawn = true;
  setTimeout(() => useStore.getState().say(def.hello, def.host, null, { mood: "warm", source: "script" }), 450);
}

function leave(d) {
  sfx("door");
  useStore.setState({ interior: null });
  place.ceil = null;
  input.respawnAt = d.out; input.respawnYaw = d.outYaw; input.respawn = true;
}

function inspect(d, it) {
  document.exitPointerLock?.();
  useStore.setState({ tnFact: it });
  const s = useStore.getState(), key = `home:${d.key}:${it.id}`;
  if (!(s.career.culture || []).includes(key)) {
    const career = { ...s.career, culture: [...(s.career.culture || []), key] };
    useStore.setState({ career });
    try { localStorage.setItem("a2046:career:v1", JSON.stringify(career)); } catch { /* private mode */ }
    sfx("revive"); award(120, KINDS[it.kind]?.label || "Culture");
  }
}

// What is near the player: a door outside, or (inside) the objects and the way out
export function interiorTarget(p) {
  const cur = useStore.getState().interior;
  let best = null, bd = 2.4;
  const add = (x, z, t) => { const dd = Math.hypot(p.x - x, p.z - z); if (dd < bd) { bd = dd; best = t; } };
  if (cur) {
    const d = doors.get(cur.key);
    if (!d) return null;
    const def = INTERIORS[d.key];
    add(...T(0, EXIT_Z, d), { type: "home", id: `out-${d.key}`, label: "Sortir", act: () => leave(d) });
    for (const it of def.items) add(...T(it.pos[0], it.pos[1], d), { type: "home", id: `it-${d.key}-${it.id}`, label: `Découvrir : ${it.title}`, act: () => inspect(d, it) });
    return best;
  }
  for (const d of doors.values()) add(d.x, d.z, { type: "home", id: `door-${d.key}`, label: `Entrer : ${INTERIORS[d.key].title}`, act: () => enter(d) });
  return best;
}

// ── visuals ──────────────────────────────────────────
const THEMES = {
  tn: { wall: "#f6f1e7", floor: "zellige", ceil: "#efe6d6", trim: "#1d6fd1", light: "#ffd9a0", window: "#bfe3f7" },
  e2012: { wall: "#d9dde3", floor: "#8a6a4a", ceil: "#eceff3", trim: "#64748b", light: "#fff1d6", window: "#9cc7ef" },
  e2015: { wall: "#2b3448", floor: "#4b3a2c", ceil: "#1e2536", trim: "#93c5fd", light: "#ffc98a", window: "#0b1530" },
  e2030: { wall: "#e8efe2", floor: "#a07c54", ceil: "#f3f6ee", trim: "#16a34a", light: "#f8ffe8", window: "#c8f0d8" },
  e2034: { wall: "#3a332b", floor: "#5a4632", ceil: "#2b251f", trim: "#f59e0b", light: "#ffb35c", window: "#2b2f3a" },
  de2006: { wall: "#ece6da", floor: "#7c5a3a", ceil: "#f4efe6", trim: "#dd0000", light: "#ffe2b0", window: "#1b2a4a" },
  t2020: { wall: "#e9e4dc", floor: "#9a7b5a", ceil: "#f5f2ec", trim: "#0ea5e9", light: "#fff3dc", window: "#bfe3f7" }
};

let zelligeTex = null;
function zellige() {
  if (zelligeTex) return zelligeTex;
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d"), cols = ["#1d4ed8", "#f8fafc", "#059669", "#f59e0b", "#f8fafc", "#b91c1c"];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    g.fillStyle = (i + j) % 2 ? "#f8fafc" : cols[(i * 3 + j * 5) % cols.length];
    g.fillRect(i * 32, j * 32, 32, 32);
    g.fillStyle = "rgba(15,23,42,.18)"; g.fillRect(i * 32, j * 32, 32, 1.5); g.fillRect(i * 32, j * 32, 1.5, 32);
    if ((i + j) % 2 === 0) { g.fillStyle = "#f8fafc"; g.beginPath(); g.moveTo(i * 32 + 16, j * 32 + 5); g.lineTo(i * 32 + 27, j * 32 + 16); g.lineTo(i * 32 + 16, j * 32 + 27); g.lineTo(i * 32 + 5, j * 32 + 16); g.fill(); }
  }
  zelligeTex = new THREE.CanvasTexture(c);
  zelligeTex.wrapS = zelligeTex.wrapT = THREE.RepeatWrapping; zelligeTex.repeat.set(6, 5);
  zelligeTex.colorSpace = THREE.SRGBColorSpace;
  return zelligeTex;
}

function B({ p, s, c, e, r = 0.8, m = 0.05, rot }) {
  return <mesh position={p} rotation={rot} castShadow receiveShadow><boxGeometry args={s} /><meshStandardMaterial color={c} roughness={r} metalness={m} emissive={e || "#000"} emissiveIntensity={e ? 1 : 0} /></mesh>;
}
function Cyl({ p, a, c, e, r = 0.7 }) {
  return <mesh position={p} castShadow><cylinderGeometry args={a} /><meshStandardMaterial color={c} roughness={r} emissive={e || "#000"} emissiveIntensity={e ? 1 : 0} /></mesh>;
}

// one small model per object to inspect
const PROPS = {
  fountain: () => <><Cyl p={[0, 0.3, 0]} a={[0.9, 1, 0.6, 24]} c="#f1f5f9" /><Cyl p={[0, 0.58, 0]} a={[0.78, 0.78, 0.05, 24]} c="#38bdf8" e="#0ea5e9" r={0.1} /><Cyl p={[0, 0.9, 0]} a={[0.08, 0.1, 0.7, 10]} c="#f1f5f9" /><mesh position={[0, 1.3, 0]}><icosahedronGeometry args={[0.32, 1]} /><meshStandardMaterial color="#16a34a" /></mesh>{[0, 1, 2, 3, 4].map((i) => <mesh key={i} position={[Math.sin(i) * 0.25, 1.45 + (i % 2) * 0.1, Math.cos(i) * 0.25]}><sphereGeometry args={[0.05, 6, 4]} /><meshStandardMaterial color="#fff" emissive="#fff" emissiveIntensity={0.4} /></mesh>)}</>,
  jar: () => <><mesh position={[0, 0.55, 0]} castShadow><sphereGeometry args={[0.42, 20, 14]} /><meshStandardMaterial color="#b45309" roughness={0.9} /></mesh><Cyl p={[0, 1.05, 0]} a={[0.16, 0.22, 0.3, 14]} c="#b45309" /><Cyl p={[0, 0.06, 0]} a={[0.6, 0.6, 0.12, 20]} c="#94a3b8" /></>,
  tea: () => <><Cyl p={[0, 0.25, 0]} a={[0.55, 0.55, 0.06, 20]} c="#a16207" r={0.3} /><Cyl p={[0, 0.12, 0]} a={[0.08, 0.1, 0.24, 8]} c="#78350f" /><mesh position={[0, 0.42, 0]}><sphereGeometry args={[0.13, 14, 10]} /><meshStandardMaterial color="#d4d4d8" metalness={0.8} roughness={0.25} /></mesh>{[0, 1, 2].map((i) => <Cyl key={i} p={[Math.sin(i * 2.1) * 0.3, 0.33, Math.cos(i * 2.1) * 0.3]} a={[0.04, 0.035, 0.1, 8]} c="#86efac" e="#22c55e" />)}<mesh position={[0, 0.85, 0]} rotation-x={-0.2}><cylinderGeometry args={[0.16, 0.18, 0.18, 16]} /><meshStandardMaterial color="#b91c1c" roughness={0.95} /></mesh></>,
  pottery: () => <><B p={[0, 0.5, 0]} s={[1.2, 0.08, 0.5]} c="#78350f" /><B p={[0, 0.25, 0]} s={[1.2, 0.5, 0.08]} c="#78350f" />{[-0.4, 0, 0.4].map((x, i) => <mesh key={x} position={[x, 0.72, 0]} castShadow><sphereGeometry args={[0.16 + i * 0.03, 14, 10]} /><meshStandardMaterial color={["#c2410c", "#e7e5e4", "#a16207"][i]} roughness={0.85} /></mesh>)}</>,
  loom: () => <><B p={[-0.6, 0.9, 0]} s={[0.08, 1.8, 0.08]} c="#78350f" /><B p={[0.6, 0.9, 0]} s={[0.08, 1.8, 0.08]} c="#78350f" /><B p={[0, 1.75, 0]} s={[1.3, 0.08, 0.08]} c="#78350f" />{["#b91c1c", "#f8fafc", "#1d4ed8", "#f59e0b", "#b91c1c", "#0f172a", "#f8fafc"].map((c, i) => <B key={i} p={[0, 0.5 + i * 0.16, 0]} s={[1.1, 0.15, 0.02]} c={c} r={1} />)}</>,
  basket: () => <><Cyl p={[0, 0.25, 0]} a={[0.4, 0.3, 0.5, 18]} c="#d6b46c" r={1} /><mesh position={[0, 0.55, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[0.32, 0.03, 6, 20]} /><meshStandardMaterial color="#a16207" /></mesh>{[0, 1, 2, 3, 4, 5].map((i) => <B key={i} p={[Math.sin(i) * 0.15, 0.7, Math.cos(i) * 0.15]} s={[0.02, 0.5, 0.02]} rot={[Math.sin(i) * 0.3, 0, Math.cos(i) * 0.3]} c="#a3a35c" />)}</>,
  net: () => <><mesh position={[0, 0.9, 0]}><torusGeometry args={[0.5, 0.025, 6, 24]} /><meshStandardMaterial color="#78350f" /></mesh><mesh position={[0, 0.9, 0]}><planeGeometry args={[0.95, 0.95, 6, 6]} /><meshStandardMaterial color="#e7e5e4" wireframe /></mesh>{[0, 1, 2].map((i) => <B key={i} p={[-0.3 + i * 0.3, 0.12, 0.2]} s={[0.08, 0.24, 0.5]} rot={[0, 0, 0.3]} c="#365314" />)}</>,
  aquarium: () => <><B p={[0, 0.35, 0]} s={[1.1, 0.7, 0.5]} c="#334155" /><mesh position={[0, 1.0, 0]}><boxGeometry args={[1.0, 0.6, 0.45]} /><meshStandardMaterial color="#67e8f9" transparent opacity={0.35} roughness={0.05} /></mesh>{[0, 1, 2, 3, 4, 5, 6].map((i) => <B key={i} p={[-0.4 + i * 0.13, 0.95, 0]} s={[0.03, 0.4, 0.02]} rot={[0, 0, Math.sin(i) * 0.2]} c="#15803d" />)}</>,
  turtle: () => <><mesh position={[0, 0.55, 0]} scale={[1, 0.45, 1.2]} castShadow><sphereGeometry args={[0.35, 18, 12]} /><meshStandardMaterial color="#92400e" roughness={0.6} /></mesh><mesh position={[0, 0.55, 0.48]}><sphereGeometry args={[0.12, 12, 8]} /><meshStandardMaterial color="#a8a29e" /></mesh>{[-1, 1].map((s) => <B key={s} p={[s * 0.38, 0.5, 0.15]} s={[0.3, 0.04, 0.14]} rot={[0, s * 0.5, 0]} c="#a8a29e" />)}<Cyl p={[0, 0.2, 0]} a={[0.55, 0.6, 0.4, 20]} c="#e7d3a7" r={1} /></>,
  tv: () => <><B p={[0, 0.3, 0]} s={[1.6, 0.6, 0.45]} c="#1f2937" /><B p={[0, 1.15, 0]} s={[1.5, 0.85, 0.06]} c="#0f172a" /><B p={[0, 1.15, 0.035]} s={[1.38, 0.75, 0.01]} c="#38bdf8" e="#0ea5e9" /></>,
  globe: () => <><Cyl p={[0, 0.35, 0]} a={[0.06, 0.18, 0.7, 10]} c="#78350f" /><mesh position={[0, 0.95, 0]} rotation-z={0.4}><sphereGeometry args={[0.3, 24, 16]} /><meshStandardMaterial color="#2563eb" roughness={0.4} emissive="#1e3a8a" emissiveIntensity={0.3} /></mesh><mesh position={[0, 0.95, 0]} rotation-z={0.4}><torusGeometry args={[0.34, 0.015, 6, 32]} /><meshStandardMaterial color="#d4d4d8" metalness={0.9} /></mesh></>,
  lamp: () => <><Cyl p={[0, 0.5, 0]} a={[0.03, 0.03, 1, 8]} c="#334155" /><Cyl p={[0, 0.03, 0]} a={[0.2, 0.22, 0.06, 14]} c="#334155" /><mesh position={[0, 1.05, 0]}><sphereGeometry args={[0.11, 14, 10]} /><meshStandardMaterial color="#fff7d6" emissive="#ffcf70" emissiveIntensity={2.5} toneMapped={false} /></mesh></>,
  telescope: () => <><Cyl p={[0, 0.45, 0]} a={[0.04, 0.04, 0.9, 6]} c="#94a3b8" /><mesh position={[0, 1.0, 0]} rotation={[0.9, 0, 0]}><cylinderGeometry args={[0.09, 0.12, 1, 14]} /><meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.3} /></mesh></>,
  radio: () => <><B p={[0, 0.35, 0]} s={[1.3, 0.7, 0.5]} c="#3f3f46" /><B p={[0, 0.9, 0]} s={[0.9, 0.4, 0.4]} c="#52525b" /><B p={[-0.15, 0.9, 0.21]} s={[0.45, 0.16, 0.01]} c="#fbbf24" e="#f59e0b" />{[0.2, 0.32].map((x) => <Cyl key={x} p={[x, 0.9, 0.21]} a={[0.04, 0.04, 0.03, 10]} c="#d4d4d8" />)}<B p={[0.35, 1.5, 0]} s={[0.02, 0.9, 0.02]} c="#a1a1aa" /></>,
  plant: () => <><Cyl p={[0, 0.25, 0]} a={[0.3, 0.24, 0.5, 14]} c="#c2410c" />{[0, 1, 2, 3, 4, 5, 6].map((i) => <mesh key={i} position={[Math.sin(i * 0.9) * 0.2, 0.7 + (i % 3) * 0.15, Math.cos(i * 0.9) * 0.2]} castShadow><icosahedronGeometry args={[0.2, 0]} /><meshStandardMaterial color={i % 2 ? "#16a34a" : "#22c55e"} /></mesh>)}</>,
  compost: () => <><B p={[0, 0.4, 0]} s={[0.8, 0.8, 0.6]} c="#65a30d" /><B p={[0, 0.82, 0]} s={[0.84, 0.05, 0.64]} c="#3f6212" /><B p={[0, 0.5, 0.31]} s={[0.4, 0.2, 0.01]} c="#ecfccb" /></>,
  workbench: () => <><B p={[0, 0.8, 0]} s={[1.5, 0.08, 0.6]} c="#a16207" />{[-0.65, 0.65].map((x) => <B key={x} p={[x, 0.4, 0]} s={[0.08, 0.8, 0.5]} c="#78350f" />)}<B p={[-0.3, 0.9, 0]} s={[0.4, 0.1, 0.3]} c="#1f2937" /><B p={[0.3, 0.88, 0.05]} s={[0.25, 0.06, 0.05]} c="#dc2626" /><Cyl p={[0.45, 0.9, -0.1]} a={[0.06, 0.06, 0.12, 10]} c="#facc15" /></>,
  books: () => <><B p={[0, 1, 0]} s={[1.6, 2, 0.4]} c="#3f2a1a" />{[0.35, 0.95, 1.55].flatMap((y) => [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map((x, i) => <B key={`${y}${x}`} p={[x, y + 0.18, 0.08]} s={[0.15, 0.36 + (i % 3) * 0.04, 0.26]} c={["#7f1d1d", "#1e3a8a", "#365314", "#a16207", "#57534e"][(i + y * 10) % 5 | 0]} />))}</>,
  seeds: () => <><B p={[0, 0.45, 0]} s={[1.1, 0.9, 0.5]} c="#57534e" />{[-0.35, 0, 0.35].flatMap((x) => [0.3, 0.65].map((y) => <B key={`${x}${y}`} p={[x, y, 0.26]} s={[0.28, 0.25, 0.02]} c="#d6d3d1" />))}{[-0.3, 0, 0.3].map((x) => <Cyl key={x} p={[x, 1.02, 0]} a={[0.08, 0.08, 0.2, 10]} c="#fde68a" r={0.2} />)}</>,
  bike: () => <>{[-0.75, 0.75].map((x) => <mesh key={x} position={[x, 0.35, 0]} rotation-y={Math.PI / 2}><torusGeometry args={[0.32, 0.04, 8, 24]} /><meshStandardMaterial color="#111827" /></mesh>)}<B p={[0.3, 0.45, 0]} s={[0.7, 0.4, 0.6]} c="#16a34a" /><B p={[-0.3, 0.65, 0]} s={[0.9, 0.05, 0.05]} c="#64748b" rot={[0, 0, -0.4]} /><B p={[-0.75, 0.9, 0]} s={[0.05, 0.05, 0.5]} c="#64748b" /><B p={[-0.15, 0.85, 0]} s={[0.25, 0.06, 0.15]} c="#1f2937" /></>,
  medkit: () => <><B p={[0, 0.45, 0]} s={[1.1, 0.9, 0.5]} c="#57534e" /><B p={[0, 1.05, 0]} s={[0.6, 0.3, 0.35]} c="#f8fafc" /><B p={[0, 1.05, 0.18]} s={[0.22, 0.07, 0.01]} c="#dc2626" /><B p={[0, 1.05, 0.18]} s={[0.07, 0.22, 0.01]} c="#dc2626" /></>,
  dishcook: () => <><Cyl p={[0, 0.3, 0]} a={[0.05, 0.05, 0.6, 8]} c="#57534e" /><mesh position={[0, 0.75, 0]} rotation-x={-0.6}><sphereGeometry args={[0.6, 24, 10, 0, Math.PI * 2, 0, 0.8]} /><meshStandardMaterial color="#e5e7eb" metalness={0.95} roughness={0.08} side={THREE.DoubleSide} /></mesh><Cyl p={[0, 0.95, 0.1]} a={[0.12, 0.12, 0.14, 12]} c="#111827" /></>,
  bottles: () => <><B p={[0, 0.2, 0]} s={[0.9, 0.4, 0.6]} c="#facc15" />{[-0.3, -0.1, 0.1, 0.3].flatMap((x) => [-0.15, 0.15].map((z) => <Cyl key={`${x}${z}`} p={[x, 0.6, z]} a={[0.05, 0.06, 0.4, 8]} c={(x + z) > 0 ? "#166534" : "#a16207"} r={0.15} />))}</>,
  wall: () => <><B p={[0, 1.1, 0]} s={[1.3, 2.2, 0.3]} c="#9ca3af" r={1} /><B p={[0, 1.3, 0.16]} s={[1.1, 0.6, 0.01]} c="#f472b6" /><B p={[-0.2, 0.7, 0.16]} s={[0.6, 0.35, 0.01]} c="#38bdf8" /><B p={[0.3, 1.8, 0.16]} s={[0.4, 0.3, 0.01]} c="#facc15" /></>,
  laptop: () => <><B p={[0, 0.75, 0]} s={[1.6, 0.06, 0.8]} c="#a16207" />{[-0.7, 0.7].map((x) => <B key={x} p={[x, 0.37, 0]} s={[0.06, 0.75, 0.7]} c="#52525b" />)}<B p={[0, 0.8, 0.1]} s={[0.5, 0.02, 0.35]} c="#d4d4d8" /><B p={[0, 0.97, -0.08]} s={[0.5, 0.33, 0.02]} rot={[-0.2, 0, 0]} c="#0f172a" e="#38bdf8" /><Cyl p={[0.5, 0.83, 0.1]} a={[0.05, 0.05, 0.1, 10]} c="#f8fafc" /></>,
  candle: () => <><Cyl p={[0, 0.4, 0]} a={[0.35, 0.35, 0.8, 16]} c="#57534e" />{[-0.12, 0.1, 0.02].map((x, i) => <group key={i} position={[x, 0.8, (i - 1) * 0.12]}><Cyl p={[0, 0.1 + i * 0.03, 0]} a={[0.035, 0.035, 0.2 + i * 0.06, 8]} c="#fef3c7" /><mesh position={[0, 0.24 + i * 0.06, 0]}><sphereGeometry args={[0.025, 6, 4]} /><meshStandardMaterial color="#ffd27a" emissive="#ff9f1c" emissiveIntensity={3} toneMapped={false} /></mesh></group>)}</>
};

// furniture per theme: [kind, x, z, rotY]
const FURNITURE = {
  tn: [["banquette", -5.4, 0, Math.PI / 2], ["banquette", 5.4, 0, -Math.PI / 2], ["rug", 0, 1.2, 0], ["lantern", 0, 0, 0]],
  e2012: [["sofa", 0, 1.6, Math.PI], ["desk", 5, 2.5, -Math.PI / 2], ["rug", 0, 0, 0], ["shelf", -5.6, 2, Math.PI / 2]],
  e2015: [["sofa", -4, 2.4, Math.PI / 2], ["desk", 4.8, 2.5, -Math.PI / 2], ["shelf", -5.6, -1, Math.PI / 2]],
  e2030: [["sofa", 0, 1.6, Math.PI], ["plants", -5.2, 2.5, 0], ["plants", 5.2, 2.5, 0], ["rug", 0, 0, 0]],
  e2034: [["cot", -4.6, 2.3, Math.PI / 2], ["crates", 4.6, 2.6, 0], ["crates", 5, 0.6, 0.4], ["rug", 0, 0.5, 0]],
  de2006: [["sofa", 0, 1.6, Math.PI], ["rug", 0, 0, 0], ["shelf", 5.6, 2, -Math.PI / 2], ["flags", 0, 0, 0]],
  t2020: [["sofa", -4, 2.4, Math.PI / 2], ["shelf", 5.6, 2, -Math.PI / 2], ["rug", 0, 0.4, 0], ["plants", 4.6, 0.2, 0]]
};
function Furniture({ kind, th }) {
  switch (kind) {
    case "banquette": return <><B p={[0, 0.22, 0]} s={[5, 0.44, 0.9]} c="#f8fafc" /><B p={[0, 0.5, 0]} s={[4.8, 0.14, 0.8]} c="#b91c1c" r={1} /><B p={[0, 0.8, -0.4]} s={[4.8, 0.6, 0.15]} c="#1d4ed8" r={1} /></>;
    case "rug": return <><B p={[0, 0.012, 0]} s={[4.2, 0.02, 2.6]} c={th.trim} r={1} /><B p={[0, 0.02, 0]} s={[3.6, 0.02, 2]} c="#b91c1c" r={1} /><B p={[0, 0.028, 0]} s={[1.6, 0.02, 0.9]} c="#f8fafc" r={1} /></>;
    case "lantern": return <group position={[0, ROOM.h - 1.1, 0]}><Cyl p={[0, 0.6, 0]} a={[0.01, 0.01, 1, 4]} c="#a16207" /><mesh><octahedronGeometry args={[0.28, 0]} /><meshStandardMaterial color="#fcd34d" emissive="#f59e0b" emissiveIntensity={2} metalness={0.6} toneMapped={false} /></mesh></group>;
    case "sofa": return <><B p={[0, 0.25, 0]} s={[3, 0.5, 1]} c={th.trim} r={1} /><B p={[0, 0.7, 0.42]} s={[3, 0.6, 0.2]} c={th.trim} r={1} />{[-1.5, 1.5].map((x) => <B key={x} p={[x, 0.45, 0]} s={[0.2, 0.5, 1]} c={th.trim} r={1} />)}</>;
    case "desk": return <><B p={[0, 0.75, 0]} s={[1.8, 0.06, 0.8]} c="#a16207" />{[-0.8, 0.8].map((x) => <B key={x} p={[x, 0.37, 0]} s={[0.06, 0.75, 0.7]} c="#52525b" />)}<B p={[0, 1.0, -0.2]} s={[0.6, 0.4, 0.03]} c="#0f172a" e="#1e40af" /></>;
    case "shelf": return <><B p={[0, 1, 0]} s={[2, 2, 0.35]} c="#78350f" />{[0.4, 1, 1.6].map((y) => <B key={y} p={[0, y + 0.15, 0.05]} s={[1.7, 0.3, 0.25]} c="#a8a29e" />)}</>;
    case "plants": return <>{[-0.6, 0, 0.6].map((x, i) => <group key={x} position={[x, 0, 0]}>{PROPS.plant()}</group>)}</>;
    case "cot": return <><B p={[0, 0.3, 0]} s={[2, 0.15, 0.9]} c="#4d7c0f" /><B p={[-0.8, 0.42, 0]} s={[0.4, 0.12, 0.6]} c="#e7e5e4" /></>;
    case "flags": return <>{["#000000", "#dd0000", "#ffce00"].map((c, i) => <B key={c} p={[0, ROOM.h - 0.7 - i * 0.25, -ROOM.d / 2 + 0.05]} s={[2.4, 0.25, 0.02]} c={c} r={1} />)}{["#1d4ed8", "#f8fafc", "#dc2626"].map((c, i) => <B key={c} p={[-2 + i * 0.5, ROOM.h - 0.95, ROOM.d / 2 - 0.06]} s={[0.5, 0.75, 0.02]} c={c} r={1} />)}</>;
    case "crates": return <><B p={[0, 0.35, 0]} s={[0.9, 0.7, 0.7]} c="#92400e" /><B p={[0.1, 0.95, 0]} s={[0.7, 0.5, 0.6]} c="#a16207" /></>;
    default: return null;
  }
}

function Room({ d }) {
  const def = INTERIORS[d.key], th = THEMES[def.theme];
  const [cx, cz] = d.center, { w, d: dp, h } = ROOM;
  const floorMat = useMemo(() => th.floor === "zellige" ? new THREE.MeshStandardMaterial({ map: zellige(), roughness: 0.45 }) : new THREE.MeshStandardMaterial({ color: th.floor, roughness: 0.75 }), [th]);
  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: th.wall, roughness: 0.95 }), [th]);
  const walls = [[0, -dp / 2, 0, w], [0, dp / 2, Math.PI, w], [-w / 2, 0, Math.PI / 2, dp], [w / 2, 0, -Math.PI / 2, dp]];
  return <group position={[cx, d.floor, cz]}>
    <mesh rotation-x={-Math.PI / 2} material={floorMat} receiveShadow><planeGeometry args={[w, dp]} /></mesh>
    <mesh rotation-x={Math.PI / 2} position={[0, h, 0]}><planeGeometry args={[w, dp]} /><meshStandardMaterial color={th.ceil} roughness={1} /></mesh>
    {walls.map(([x, z, ry, len], i) => <group key={i} position={[x, 0, z]} rotation-y={ry}>
      <mesh position={[0, h / 2, 0]} material={wallMat} receiveShadow><planeGeometry args={[len, h]} /></mesh>
      {/* tiled dado (Tunisia) or skirting */}
      <mesh position={[0, def.theme === "tn" ? 0.55 : 0.06, 0.01]}><planeGeometry args={[len, def.theme === "tn" ? 1.1 : 0.12]} />
        {def.theme === "tn" ? <meshStandardMaterial map={zellige()} roughness={0.35} /> : <meshStandardMaterial color={th.trim} />}</mesh>
      {/* a window on each side wall */}
      {i >= 2 && <group position={[0, 2.2, 0.02]}>
        <mesh><planeGeometry args={[1.6, 1.4]} /><meshStandardMaterial color={th.window} emissive={th.window} emissiveIntensity={0.9} /></mesh>
        <mesh position={[0, 0, 0.02]}><planeGeometry args={[0.06, 1.4]} /><meshStandardMaterial color={th.trim} /></mesh>
        <mesh position={[0, 0, 0.02]}><planeGeometry args={[1.6, 0.06]} /><meshStandardMaterial color={th.trim} /></mesh>
      </group>}
    </group>)}
    {/* the way out: the door on the +z wall */}
    <group position={[0, 0, dp / 2 - 0.03]} rotation-y={Math.PI}>
      <mesh position={[0, 1.15, 0]}><planeGeometry args={[1.4, 2.3]} /><meshStandardMaterial color={def.theme === "tn" ? "#1d6fd1" : "#6b4f37"} roughness={0.6} /></mesh>
      <mesh position={[0.5, 1.1, 0.02]}><sphereGeometry args={[0.05, 8, 6]} /><meshStandardMaterial color="#d4af37" metalness={0.9} roughness={0.3} /></mesh>
      <Billboard position={[0, 2.7, 0.1]}><Text font={FONT} fontSize={0.16} color="#f8fafc" outlineWidth={0.01} outlineColor="#0f172a">SORTIE  (E)</Text></Billboard>
    </group>
    {def.theme === "tn" && [-3, 0, 3].map((x) => <mesh key={x} position={[x, h - 0.12, 0]}><boxGeometry args={[0.22, 0.22, dp]} /><meshStandardMaterial color="#78350f" roughness={0.9} /></mesh>)}
    {(FURNITURE[def.theme] || []).map(([k, x, z, ry], i) => <group key={i} position={[x, 0, z]} rotation-y={ry}><Furniture kind={k} th={th} /></group>)}
    {def.items.map((it) => <group key={it.id} position={[it.pos[0], 0, it.pos[1]]}>
      {PROPS[it.prop]?.()}
      <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[0.72, 0.8, 40]} /><meshBasicMaterial color={KINDS[it.kind]?.color || "#f472b6"} toneMapped={false} /></mesh>
    </group>)}
    <Host def={def} />
    <pointLight position={[0, h - 0.6, 0]} intensity={18} distance={16} decay={2} color={th.light} />
    <pointLight position={[0, 2.2, dp / 2 - 1.5]} intensity={6} distance={9} decay={2} color={th.light} />
    <Billboard position={[0, h - 0.55, -dp / 2 + 0.4]}><Text font={FONT} fontSize={0.26} color={th.trim} outlineWidth={0.012} outlineColor="#0f172a">{def.title}</Text></Billboard>
  </group>;
}

// the host, standing in the room: looks at you, gestures and moves the lips while speaking
function Host({ def }) {
  const talking = useStore((s) => s.caption?.speaker === def.host);
  return <group position={[-2.2, 0, -1.2]} rotation-y={0.35}>
    <ModelBoundary fallback={<FallbackPerson color="#e2e8f0" />}><Suspense fallback={null}>
      <Model name={def.model} character height={def.model === "archivist" ? 1.72 : 1.78} talking={talking} speakerId={npcIdOf(def.host.split(",")[0])} />
    </Suspense></ModelBoundary>
  </group>;
}

// Rendered by the level: the room you are in (only that one), and a glowing sign at each door.
export function Interiors({ list }) {
  const cur = useStore((s) => s.interior);
  useEffect(() => { const offs = list.map(registerDoor); return () => offs.forEach((f) => f()); }, [list]);
  const inside = cur && list.find((d) => d.key === cur.key);
  return <>
    {inside && <Room d={inside} />}
    {!cur && list.map((d) => <group key={d.key} position={[d.x, d.floor, d.z]}>
      {d.frame && <group rotation-y={d.outYaw + Math.PI}>
        <mesh position={[0, 1.15, 0.05]}><boxGeometry args={[1.4, 2.3, 0.1]} /><meshStandardMaterial color="#6b4f37" roughness={0.6} /></mesh>
        <mesh position={[0, 2.4, 0.05]}><boxGeometry args={[1.7, 0.15, 0.2]} /><meshStandardMaterial color="#d4d4d8" /></mesh>
      </group>}
      <pointLight position={[0, 2.6, 0]} intensity={3} distance={5} color="#ffd9a0" />
      <Billboard position={[0, 2.95, 0]}><Text font={FONT} fontSize={0.2} color="#fde68a" outlineWidth={0.012} outlineColor="#0f172a">{INTERIORS[d.key].title}</Text></Billboard>
    </group>)}
  </>;
}
