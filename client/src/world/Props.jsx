// Era set dressing, built from PROPS (props.js). Procedural meshes only: offline, light, no assets.
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { LAYOUT, roomCenterZ } from "@shared/game.js";
import { MUSEUM } from "@shared/museum.js";
import { useStore } from "../state/store.js";
import { PROPS } from "./props.js";
import { PhysBody } from "./Physics.jsx";

const metal = new THREE.MeshStandardMaterial({ color: "#1f2937", metalness: 0.7, roughness: 0.35 });
const dark = new THREE.MeshStandardMaterial({ color: "#0f172a", metalness: 0.4, roughness: 0.6 });
const wood = new THREE.MeshStandardMaterial({ color: "#3f2d20", roughness: 0.8 });
const leaf = new THREE.MeshStandardMaterial({ color: "#166534", roughness: 0.9, flatShading: true });
const panel = new THREE.MeshStandardMaterial({ color: "#1e3a8a", metalness: 0.8, roughness: 0.2, emissive: "#1d4ed8", emissiveIntensity: 0.25 });
const glow = (c, i = 1.6) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, toneMapped: false });

export default function Props() {
  return <>
    {PROPS.map((list, r) => (
      <group key={r} position={[0, 0, roomCenterZ(r)]}>
        {list.map((p, i) => <Prop key={i} p={p} color={MUSEUM.rooms[r].color} room={r} />)}
      </group>
    ))}
    <LooseObjects />
  </>;
}

// Physical objects per era (world coordinates), tucked near the door walls away from the
// aisle, the exhibits and the puzzle spots: the beam, the player and explosions move them.
const LOOSE = [
  ["crate", "canister", "server"], ["orb", "canister", "crate"], ["pot", "crate", "barrel"], ["debris", "server", "debris"], ["orb", "pot", "orb"]
];
function LooseObjects() {
  const list = useMemo(() => {
    const out = [];
    LOOSE.forEach((types, r) => {
      const zc = roomCenterZ(r);
      [[-7.2, 12.4], [7.4, -12.3], [-6.8, -12.5]].forEach(([x, z], k) => {
        out.push([r, types[k], [x, undefined, zc + z]]);
        if (types[k] === "crate") out.push([r, "crate", [x + 0.1, 0.96, zc + z]]);
      });
    });
    return out;
  }, []);
  return list.map(([r, type, pos], i) => <PhysBody key={i} type={type} pos={pos} color={MUSEUM.rooms[r].color} />);
}

function Prop({ p, color, room }) {
  const pos = [p.x, 0, p.z];
  switch (p.type) {
    case "rack": return <Rack pos={pos} p={p} color={color} />;
    case "desk": return <Desk pos={pos} color={color} />;
    case "dish": return <Dish pos={pos} />;
    case "console": return <Console pos={pos} p={p} color={color} />;
    case "telescope": return <Telescope pos={pos} />;
    case "solar": return <Solar pos={pos} p={p} />;
    case "tree": return <Tree pos={pos} />;
    case "fallen": return <group position={pos} rotation={[0, p.rot || 0, 0.12]}>
      <mesh position={[0, 0.45, 0]} material={metal}><boxGeometry args={[p.w, 0.9, p.d]} /></mesh>
      <mesh position={[0.4, 0.5, p.d / 2 + 0.01]} material={glow("#ef4444", 0.8)}><planeGeometry args={[0.3, 0.05]} /></mesh></group>;
    case "debris": return <group position={pos}>{[[0, 0.25, 0, 0.6], [0.4, 0.15, 0.3, 0.35], [-0.3, 0.5, -0.2, 0.4]].map(([x, y, z, s], i) =>
      <mesh key={i} position={[x, y, z]} rotation={[i, i * 2, 0]} material={dark}><boxGeometry args={[s, s, s]} /></mesh>)}</group>;
    case "column": return <mesh position={[p.x, p.h / 2, p.z]} material={metal}><cylinderGeometry args={[0.42, 0.5, p.h, 12]} /></mesh>;
    case "cables": return <Cables color={color} />;
    case "stars": return <Stars />;
    case "holo": return <Holo color={color} />;
    case "eye": return <OracleEye />;
    case "beacon": return <Beacons />;
    default: return null;
  }
}

function Rack({ pos, p, color }) {
  const leds = useMemo(() => glow(p.broken ? "#ef4444" : color, p.broken ? 0.6 : 1.4), [color, p.broken]);
  return (
    <group position={pos} rotation={[0, 0, p.broken ? 0.06 : 0]}>
      <mesh position={[0, p.h / 2, 0]} material={dark}><boxGeometry args={[p.w, p.h, p.d]} /></mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[-Math.sign(p.x) * (p.w / 2 + 0.01), 0.3 + i * 0.35, 0]} rotation={[0, -Math.sign(p.x) * Math.PI / 2, 0]} material={leds}>
          <planeGeometry args={[p.d * 0.8, 0.04]} />
        </mesh>
      ))}
    </group>
  );
}

function Desk({ pos, color }) {
  const screen = useMemo(() => glow(color, 0.9), [color]);
  return (
    <group position={pos}>
      <mesh position={[0, 0.75, 0]} material={wood}><boxGeometry args={[2.2, 0.08, 1]} /></mesh>
      {[-0.95, 0.95].map((x) => <mesh key={x} position={[x, 0.36, 0]} material={metal}><boxGeometry args={[0.08, 0.72, 0.9]} /></mesh>)}
      {[-0.5, 0.5].map((x) => (
        <group key={x} position={[x, 1.1, -0.2]}>
          <mesh material={metal}><boxGeometry args={[0.75, 0.48, 0.04]} /></mesh>
          <mesh position={[0, 0, 0.025]} material={screen}><planeGeometry args={[0.68, 0.4]} /></mesh>
          <mesh position={[0, -0.3, 0]} material={metal}><boxGeometry args={[0.06, 0.2, 0.06]} /></mesh>
        </group>
      ))}
    </group>
  );
}

function Dish({ pos }) {
  return (
    <group position={pos}>
      <mesh position={[0, 0.5, 0]} material={metal}><cylinderGeometry args={[0.15, 0.4, 1, 10]} /></mesh>
      <mesh position={[0, 1.4, 0]} rotation={[-0.9, 0.4, 0]} material={panel}>
        <sphereGeometry args={[0.9, 20, 10, 0, Math.PI * 2, 0, 0.9]} />
      </mesh>
    </group>
  );
}

function Console({ pos, p, color }) {
  const screen = useMemo(() => glow(color, 0.7), [color]);
  return (
    <group position={pos}>
      <mesh position={[0, p.h / 2, 0]} material={dark}><boxGeometry args={[p.w, p.h, p.d]} /></mesh>
      <mesh position={[-Math.sign(p.x) * 0.2, p.h + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} material={screen}><planeGeometry args={[0.5, p.d * 0.8]} /></mesh>
    </group>
  );
}

function Telescope({ pos }) {
  return (
    <group position={pos}>
      {[0, 2.1, 4.2].map((a) => <mesh key={a} position={[Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3]} rotation={[Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]} material={metal}><cylinderGeometry args={[0.03, 0.03, 1.3]} /></mesh>)}
      <mesh position={[0, 1.6, 0]} rotation={[0.9, 0.5, 0]} material={panel}><cylinderGeometry args={[0.18, 0.25, 1.6, 14]} /></mesh>
    </group>
  );
}

function Solar({ pos, p }) {
  return (
    <group position={pos}>
      <mesh position={[0, 0.5, 0]} material={metal}><boxGeometry args={[0.1, 1, 0.1]} /></mesh>
      <mesh position={[0, 1.05, 0]} rotation={[0, 0, -Math.sign(p.x) * 0.5]} material={panel}><boxGeometry args={[p.w, 0.06, p.d]} /></mesh>
    </group>
  );
}

function Tree({ pos }) {
  return (
    <group position={pos}>
      <mesh position={[0, 0.3, 0]} material={wood}><cylinderGeometry args={[0.6, 0.5, 0.6, 8]} /></mesh>
      <mesh position={[0, 1.1, 0]} material={wood}><cylinderGeometry args={[0.08, 0.12, 1.2, 6]} /></mesh>
      <mesh position={[0, 2.1, 0]} material={leaf}><icosahedronGeometry args={[0.8, 0]} /></mesh>
      <mesh position={[0.3, 2.7, 0.1]} material={leaf}><icosahedronGeometry args={[0.5, 0]} /></mesh>
    </group>
  );
}

function Cables({ color }) {
  const mat = useMemo(() => glow(color, 0.5), [color]);
  // glowing data lines on the floor, from the racks to the core
  return [-1, 1].flatMap((s) => [-4, 4].map((z) => (
    <mesh key={`${s}${z}`} position={[s * 5.6, 0.015, z]} rotation={[-Math.PI / 2, 0, 0]} material={mat}>
      <planeGeometry args={[10.8, 0.06]} />
    </mesh>
  )));
}

function Stars() {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pts = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) {
      pts[i * 3] = (Math.random() - 0.5) * (LAYOUT.roomW - 1);
      pts[i * 3 + 1] = LAYOUT.roomH - 0.05;
      pts[i * 3 + 2] = (Math.random() - 0.5) * (LAYOUT.roomD - 1);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    return g;
  }, []);
  return <points geometry={geo}><pointsMaterial color="#e0e7ff" size={0.06} sizeAttenuation /></points>;
}

function Holo({ color }) {
  const ref = useRef();
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, side: THREE.DoubleSide }), [color]);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const reduced = useStore.getState().settings.reducedMotion;
    mat.opacity = 0.18 + (reduced ? 0 : Math.abs(Math.sin(clock.elapsedTime * 1.3)) * 0.12);
    if (!reduced) ref.current.rotation.y = clock.elapsedTime * 0.15;
  });
  return (
    <group ref={ref} position={[0, 4.6, 0]}>
      {[0, 1, 2].map((i) => <mesh key={i} rotation={[0, (i * Math.PI * 2) / 3, 0]} position={[0, 0, 0]} material={mat}>
        <planeGeometry args={[3.2, 1.6]} /></mesh>)}
    </group>
  );
}

function OracleEye() {
  const pupil = useRef();
  const phase = useStore((s) => s.game.phase);
  const mat = useMemo(() => glow("#ef4444", 1.2), []);
  useFrame(({ clock }) => {
    if (!pupil.current) return;
    const awake = phase !== "PAST";
    mat.emissiveIntensity = awake ? 2.5 : 0.25 + Math.abs(Math.sin(clock.elapsedTime * 0.4)) * 0.3;
  });
  return (
    <group position={[0, LAYOUT.roomH - 0.4, -LAYOUT.roomD / 2 + 1]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={dark}><cylinderGeometry args={[1.3, 1.3, 0.2, 32]} /></mesh>
      <mesh ref={pupil} position={[0, -0.12, 0]} rotation={[Math.PI / 2, 0, 0]} material={mat}><cylinderGeometry args={[0.45, 0.45, 0.06, 24]} /></mesh>
    </group>
  );
}

function Beacons() {
  const lights = useRef([]);
  useFrame(({ clock }) => {
    const reduced = useStore.getState().settings.reducedMotion;
    lights.current.forEach((l, i) => {
      if (!l) return;
      l.intensity = reduced ? 6 : 4 + Math.max(0, Math.sin(clock.elapsedTime * 3 + i * 2)) * 14;
    });
  });
  return [[-11, 3.5, -10], [11, 3.5, 10], [-11, 3.5, 10], [11, 3.5, -10]].map((p, i) => (
    <group key={i} position={p}>
      <mesh material={glow("#ef4444", 2)}><sphereGeometry args={[0.15, 10, 8]} /></mesh>
      {i === 0 && <pointLight ref={(el) => (lights.current[i] = el)} position={[11, 0, 10]} color="#ef4444" distance={26} decay={1.4} />}
    </group>
  ));
}
