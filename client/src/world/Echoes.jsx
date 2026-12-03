// Échos: hidden memory fragments in the atrium, every gallery and every era. Some float high:
// jump, or climb a pedestal or a crate, to reach them. They hum louder as you get close
// (a radar for the ears), and stay collected between games.
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { roomCenterZ, ROOM_COUNT } from "@shared/game.js";
import { expeditionOrigin, EXPEDITIONS } from "@shared/expeditions.js";
import { useStore } from "../state/store.js";
import { playerPos } from "./targets.js";
import { sfx } from "../audio/sfx.js";
import { collectEcho } from "../game/progress.js";

// [x, y, z]: y ≈ 0.9 on the floor, ≈ 1.9 needs a jump, ≈ 2.5 needs a perch
const ROOM_SPOTS = [[-3.6, 0.9, -11.5], [3.6, 1.9, 11.2], [-7, 1.9, 6], [7.2, 0.9, -6.4], [0, 1.9, -12.6]];
const ERA_SPOTS = [[-4, 0.9, -18], [4, 1.9, -6], [-3, 0.9, 6], [8.5, 0.9, 14], [-8.5, 1.9, -28], [2, 1.9, 24]];
export const ECHOES = [
  ...[[0, 2.5, 9], [-12.5, 0.9, 20], [12.5, 1.9, 20], [-9, 1.9, 4], [9, 0.9, 11], [0, 1.9, 2]].map((p, k) => ({ id: `a${k}`, area: "atrium", p })),
  ...Array.from({ length: ROOM_COUNT }, (_, r) => ROOM_SPOTS.map(([x, y, z], k) => ({ id: `r${r}-${k}`, area: "museum", p: [x, y, roomCenterZ(r) + z] }))).flat(),
  ...EXPEDITIONS.flatMap((_, e) => { const [ox, oz] = expeditionOrigin(e); return ERA_SPOTS.map(([x, y, z], k) => ({ id: `e${e}-${k}`, area: `era${e}`, p: [ox + x, y, oz + z] })); })
];

const mat = new THREE.MeshStandardMaterial({ color: "#fef3c7", emissive: "#fbbf24", emissiveIntensity: 2.4, toneMapped: false });
const haloMat = new THREE.MeshBasicMaterial({ color: "#fbbf24", transparent: true, opacity: 0.18, depthWrite: false });

export default function Echoes() {
  const era = useStore((s) => s.expedition);
  const got = useStore((s) => s.career.echoes);
  const area = era == null ? null : `era${era}`;
  const list = useMemo(() => ECHOES.filter((e) => (area ? e.area === area : e.area === "atrium" || e.area === "museum") && !got.includes(e.id)), [area, got]);
  return <>{list.map((e) => <Echo key={e.id} e={e} />)}<Radar list={list} /></>;
}

function Echo({ e }) {
  const g = useRef();
  const reduced = useStore((s) => s.settings.reducedMotion);
  useFrame(({ clock }) => {
    if (!g.current) return;
    const t = clock.elapsedTime;
    if (!reduced) { g.current.rotation.y = t * 1.6; g.current.position.y = e.p[1] + Math.sin(t * 2 + e.p[0]) * 0.08; }
    // pickup: body centre near the echo (a high echo needs the player's feet off the ground)
    const dx = playerPos.x - e.p[0], dz = playerPos.z - e.p[2], dy = (playerPos.y || 0) + 1 - e.p[1];
    if (dx * dx + dz * dz < 0.8 && Math.abs(dy) < 0.75 && !useStore.getState().cinematic) collectEcho(e.id, ECHOES.length);
  });
  return (
    <group ref={g} position={e.p}>
      <mesh material={mat} scale={[0.16, 0.26, 0.16]}><octahedronGeometry args={[1, 0]} /></mesh>
      <mesh material={haloMat}><sphereGeometry args={[0.34, 12, 10]} /></mesh>
      <pointLight color="#fbbf24" intensity={2.5} distance={3.5} />
    </group>
  );
}

// The closest echo pings faster and higher as you approach
function Radar({ list }) {
  const next = useRef(0);
  useFrame(({ clock }) => {
    let best = Infinity;
    for (const e of list) best = Math.min(best, Math.hypot(playerPos.x - e.p[0], playerPos.z - e.p[2]));
    if (best > 9 || clock.elapsedTime < next.current) return;
    next.current = clock.elapsedTime + 0.25 + best * 0.17;
    sfx("tick", { vol: 0.18 * (1 - best / 9) + 0.04, pitch: 1.6 - best * 0.08, x: playerPos.x, z: playerPos.z });
  });
  return null;
}
