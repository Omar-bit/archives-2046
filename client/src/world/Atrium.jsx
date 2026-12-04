// The atrium: the museum's grand hall in front of the galleries. A 2046 chronosphere hologram
// of the four eras, the dormant eye of ORACLE above it, era banners and light shafts.
// Also the place where the hero first appears (intro cinematic) and where physics props wait.
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, MeshReflectorMaterial } from "@react-three/drei";
import { surface } from "./textures.js";
import * as THREE from "three";
import { LAYOUT } from "@shared/game.js";
import { MUSEUM } from "@shared/museum.js";
import { useStore } from "../state/store.js";
import { FONT_TITLE, FONT_BODY } from "./Museum.jsx";
import { PhysBody } from "./Physics.jsx";
import { playerPos } from "./targets.js";
import { TunisianFlag } from "./Tunisia.jsx";

export const ATRIUM = { halfW: 15, depth: 22, height: 11, doorW: 5, doorH: 5 };
const { halfW: HW, depth: AD, height: AH, doorW: DW, doorH: DH } = ATRIUM;
const T = LAYOUT.wallT;

const wall = new THREE.MeshStandardMaterial({ ...surface("concrete", [5, 2]), color: "#7d869a", roughness: 0.95, metalness: 0.05 });
const floor = new THREE.MeshStandardMaterial({ ...surface("tiles", [7.5, 5.5]), color: "#8f99ad", roughness: 0.35, metalness: 0.35, bumpScale: 0.25 });
const trim = new THREE.MeshStandardMaterial({ color: "#22d3ee", emissive: "#22d3ee", emissiveIntensity: 1.6, toneMapped: false });

export default function Atrium() {
  const segW = HW - DW / 2;
  return (
    <group>
      {/* the Moon arch: Apollo 11, 1969 */}
      <group position={[12.5, 0, 12]} rotation-y={-Math.PI / 2}>
        {[-1.3, 1.3].map((x) => <mesh key={x} position={[x, 1.4, 0]}><boxGeometry args={[0.5, 2.8, 0.5]} /><meshStandardMaterial color="#e5e7eb" metalness={0.6} /></mesh>)}
        <mesh position={[0, 2.8, 0]}><torusGeometry args={[1.3, 0.25, 10, 32, Math.PI]} /><meshStandardMaterial color="#d4a017" metalness={0.9} roughness={0.3} /></mesh>
        <mesh position={[0, 1.6, -0.05]}><planeGeometry args={[2.1, 3.2]} /><meshStandardMaterial color="#0b1020" emissive="#94a3b8" emissiveIntensity={0.6} transparent opacity={0.75} /></mesh>
        <Text font={FONT_TITLE} position={[0, 4.6, 0.1]} fontSize={0.3} color="#fff" outlineWidth={0.02} outlineColor="#d4a017">APOLLO 11  |  1969</Text>
      </group>
      {/* the stadium arch: Berlin, World Cup final 2006 */}
      <group position={[-12.5, 0, 20]} rotation-y={Math.PI / 2}>
        {[-1.3, 1.3].map((x) => <mesh key={x} position={[x, 1.4, 0]}><boxGeometry args={[0.5, 2.8, 0.5]} /><meshStandardMaterial color="#e5e7eb" /></mesh>)}
        <mesh position={[0, 2.8, 0]}><torusGeometry args={[1.3, 0.25, 10, 32, Math.PI]} /><meshStandardMaterial color="#16a34a" /></mesh>
        <mesh position={[0, 1.6, -0.05]}><planeGeometry args={[2.1, 3.2]} /><meshStandardMaterial color="#4ade80" emissive="#16a34a" emissiveIntensity={1.4} transparent opacity={0.6} /></mesh>
        <Text font={FONT_TITLE} position={[0, 4.6, 0.1]} fontSize={0.3} color="#fff" outlineWidth={0.02} outlineColor="#16a34a">BERLIN 2006</Text>
      </group>
      {/* the Tunisian arch: a stopover by the sea (E to step through) */}
      <group position={[-12.5, 0, 12]} rotation-y={Math.PI / 2}>
        {[-1.3, 1.3].map((x) => <mesh key={x} position={[x, 1.4, 0]}><boxGeometry args={[0.5, 2.8, 0.5]} /><meshStandardMaterial color="#f8f6f1" /></mesh>)}
        <mesh position={[0, 2.8, 0]}><torusGeometry args={[1.3, 0.25, 10, 32, Math.PI]} /><meshStandardMaterial color="#e70013" /></mesh>
        <mesh position={[0, 1.6, -0.05]}><planeGeometry args={[2.1, 3.2]} /><meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.4} transparent opacity={0.6} /></mesh>
        <Text font={FONT_TITLE} position={[0, 4.6, 0.1]} fontSize={0.3} color="#fff" outlineWidth={0.02} outlineColor="#e70013">ESCALE EN TUNISIE</Text>
        <TunisianFlag position={[2.2, -0.2, 0]} scale={0.55} />
      </group>
      {/* floor with a glowing compass rose, ceiling */}
      <AtriumFloor />
      <mesh rotation-x={Math.PI / 2} position={[0, AH, AD / 2]}><planeGeometry args={[HW * 2, AD]} /><meshStandardMaterial color="#080b14" /></mesh>
      {[2.6, 4.2, 5.4].map((r, i) => (
        <mesh key={r} rotation-x={-Math.PI / 2} position={[0, 0.012 + i * 0.001, 9]}>
          <ringGeometry args={[r, r + 0.05, 96]} /><meshBasicMaterial color={i === 1 ? "#a78bfa" : "#22d3ee"} transparent opacity={0.55} />
        </mesh>
      ))}
      {/* walls */}
      <mesh position={[-HW, AH / 2, AD / 2]} material={wall}><boxGeometry args={[T, AH, AD]} /></mesh>
      <mesh position={[HW, AH / 2, AD / 2]} material={wall}><boxGeometry args={[T, AH, AD]} /></mesh>
      <mesh position={[0, AH / 2, AD]} material={wall}><boxGeometry args={[HW * 2, AH, T]} /></mesh>
      {/* front wall with the gallery doorway */}
      <mesh position={[-HW + segW / 2, AH / 2, 0]} material={wall}><boxGeometry args={[segW, AH, T]} /></mesh>
      <mesh position={[HW - segW / 2, AH / 2, 0]} material={wall}><boxGeometry args={[segW, AH, T]} /></mesh>
      <mesh position={[0, (AH + DH) / 2, 0]} material={wall}><boxGeometry args={[DW, AH - DH, T]} /></mesh>
      {/* glowing door frame */}
      <mesh position={[-DW / 2, DH / 2, T / 2 + 0.02]} material={trim}><boxGeometry args={[0.08, DH, 0.04]} /></mesh>
      <mesh position={[DW / 2, DH / 2, T / 2 + 0.02]} material={trim}><boxGeometry args={[0.08, DH, 0.04]} /></mesh>
      <mesh position={[0, DH, T / 2 + 0.02]} material={trim}><boxGeometry args={[DW + 0.08, 0.08, 0.04]} /></mesh>
      {/* floor trims along the walls */}
      {[-1, 1].map((s) => <mesh key={s} position={[s * (HW - 0.2), 0.03, AD / 2]} material={trim}><boxGeometry args={[0.05, 0.05, AD]} /></mesh>)}

      <group position={[0, 7.4, T / 2 + 0.03]}>
        <Text font={FONT_TITLE} fontSize={0.95} color="#e2e8f0" anchorX="center" outlineWidth={0.01} outlineColor="#22d3ee">LES ARCHIVES DE 2046</Text>
        <Text font={FONT_BODY} fontSize={0.3} color="#94a3b8" position={[0, -0.85, 0]} anchorX="center">
          Le musée des réussites de l'Humanité  |  2006 – 2046
        </Text>
      </group>

      <Banners />
      <Chronosphere />
      <OracleEye />
      <Shafts />
      <pointLight position={[0, 6, 9]} color="#67e8f9" intensity={30} distance={22} />
      <pointLight position={[0, 4, 19]} color="#a78bfa" intensity={14} distance={16} />
      <AtriumProps />
    </group>
  );
}

// Polished stone floor: real mirror-like reflections in high quality, plain PBR otherwise
function AtriumFloor() {
  const high = useStore((s) => s.settings.quality !== "low");
  const tiles = useMemo(() => surface("tiles", [7.5, 5.5]), []);
  return (
    // keyed: a fresh mesh on each quality switch (swapping the material prop to undefined left the
    // floor without any material and crashed every frame)
    <mesh key={high ? "mirror" : "plain"} rotation-x={-Math.PI / 2} position={[0, 0, AD / 2]} receiveShadow {...(high ? {} : { material: floor })}>
      <planeGeometry args={[HW * 2, AD]} />
      {high && <MeshReflectorMaterial {...tiles} color="#8f99ad" blur={[400, 120]} resolution={512} mixBlur={1} mixStrength={2.2} mixContrast={1}
        roughness={0.4} metalness={0.4} depthScale={1.1} minDepthThreshold={0.4} maxDepthThreshold={1.4} mirror={0.6} />}
    </mesh>
  );
}

// Tall banners on the side walls, one per era, with its years
function Banners() {
  return MUSEUM.rooms.slice(0, 4).map((room, i) => {
    const side = i % 2 ? 1 : -1, z = 5 + Math.floor(i / 2) * 9;
    return (
      <group key={room.id} position={[side * (HW - 0.12), 5.2, z]} rotation-y={-side * Math.PI / 2}>
        <mesh><planeGeometry args={[2.6, 7]} /><meshStandardMaterial color={room.color} emissive={room.color} emissiveIntensity={0.18} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, -3.4, 0.01]}><planeGeometry args={[2.6, 0.12]} /><meshBasicMaterial color={room.color} toneMapped={false} /></mesh>
        <Text font={FONT_TITLE} fontSize={0.3} color="#0b1020" anchorX="center" position={[0, 2.6, 0.02]} maxWidth={2.3} textAlign="center">{room.era}</Text>
        <Text font={FONT_BODY} fontSize={0.2} color="#0b1020" anchorX="center" position={[0, 1.9, 0.02]} maxWidth={2.3} textAlign="center">{room.name}</Text>
      </group>
    );
  });
}

// A slowly turning sphere of time: four rings (one per era) that light up as memories are restored.
function Chronosphere() {
  const g = useRef(), core = useRef();
  const rooms = useStore((s) => s.game.rooms);
  const reduced = useStore((s) => s.settings.reducedMotion);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!g.current || reduced) return;
    g.current.children.forEach((r, i) => { r.rotation.x = t * (0.15 + i * 0.07) + i; r.rotation.y = t * (0.22 - i * 0.04); });
    core.current.scale.setScalar(1 + Math.sin(t * 2) * 0.06);
  });
  return (
    <group position={[0, 0, 9]}>
      <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[1.3, 1.6, 1, 32]} /><meshStandardMaterial color="#1c2336" metalness={0.7} roughness={0.3} /></mesh>
      <mesh position={[0, 1.02, 0]} material={trim}><torusGeometry args={[1.25, 0.03, 8, 64]} /></mesh>
      <group position={[0, 3.4, 0]}>
        <mesh ref={core}><icosahedronGeometry args={[0.5, 2]} /><meshStandardMaterial color="#e0f2fe" emissive="#67e8f9" emissiveIntensity={2.2} toneMapped={false} /></mesh>
        <group ref={g}>
          {MUSEUM.rooms.slice(0, 4).map((room, i) => {
            const on = rooms[i]?.restored;
            return (
              <mesh key={room.id}>
                <torusGeometry args={[1.1 + i * 0.32, on ? 0.05 : 0.02, 8, 96]} />
                <meshBasicMaterial color={room.color} transparent opacity={on ? 1 : 0.3} toneMapped={false} />
              </mesh>
            );
          })}
        </group>
      </group>
    </group>
  );
}

// The eye of ORACLE above the doorway: dormant (dim, half-closed) until the 2033 collapse.
function OracleEye() {
  const iris = useRef(), lid = useRef();
  const phase = useStore((s) => s.game.phase);
  const watching = useStore((s) => s.game.rooms[0]?.restored);
  const cine = useStore((s) => s.cinematic?.id);
  const awake = phase === "COLLAPSE" || phase === "RESCUE" || cine === "awaken";
  useFrame(({ clock }) => {
    if (!iris.current) return;
    const t = clock.elapsedTime;
    // once awake, the iris follows the Archivist
    iris.current.position.x = watching || awake ? THREE.MathUtils.clamp(playerPos.x * 0.03, -0.4, 0.4) : Math.sin(t * 0.4) * 0.25;
    iris.current.material.emissiveIntensity = awake ? 3 + Math.sin(t * 8) : 0.6 + Math.sin(t * 0.8) * 0.3;
    lid.current.scale.y = THREE.MathUtils.lerp(lid.current.scale.y, awake ? 0.1 : watching ? 0.38 : 0.62, 0.05);
  });
  return (
    <group position={[0, 9.4, T / 2 + 0.05]}>
      <mesh><circleGeometry args={[1.1, 48]} /><meshStandardMaterial color="#1e1b2e" /></mesh>
      <mesh ref={iris} position={[0, 0, 0.02]}><circleGeometry args={[0.42, 32]} /><meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.6} toneMapped={false} /></mesh>
      <mesh ref={lid} position={[0, 0.55, 0.04]} scale={[1, 0.62, 1]}><planeGeometry args={[2.4, 1.8]} /><meshStandardMaterial color="#121827" /></mesh>
      <mesh position={[0, 0, 0.01]}><ringGeometry args={[1.1, 1.18, 48]} /><meshBasicMaterial color="#7f1d1d" /></mesh>
    </group>
  );
}

// Soft volumetric shafts from the skylights
function Shafts() {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#bae6fd", transparent: true, opacity: 0.035, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), []);
  return [[-7, 6], [7, 6], [-7, 16], [7, 16]].map(([x, z]) => (
    <mesh key={`${x}${z}`} position={[x, AH / 2, z]} rotation-z={x > 0 ? -0.18 : 0.18} material={mat}>
      <cylinderGeometry args={[0.9, 2.2, AH, 16, 1, true]} />
    </mesh>
  ));
}

// Crates of archives being unpacked, canisters, an orb: kick them, shoot them.
function AtriumProps() {
  const list = useMemo(() => [
    ["crate", [-9, 0.32, 4]], ["crate", [-9.2, 0.96, 4.1]], ["crate", [-8.3, 0.32, 4.4]], ["crate", [-9.6, 0.32, 3.4]],
    ["canister", [9, 0.26, 4]], ["canister", [9.5, 0.26, 4.6]], ["canister", [8.6, 0.26, 4.8]],
    ["barrel", [11, 0.34, 18]], ["barrel", [11.7, 0.34, 18.6]],
    ["crate", [-11, 0.32, 18]], ["crate", [-11, 0.96, 18]], ["server", [-10.2, 0.3, 18.5]],
    ["orb", [4, 0.24, 13]], ["orb", [-4, 0.24, 13]], ["pot", [-13.5, 0.27, 1.5]], ["pot", [13.5, 0.27, 1.5]]
  ], []);
  return list.map(([type, pos], i) => <PhysBody key={i} type={type} pos={pos} color={i % 3 ? "#22d3ee" : "#a78bfa"} />);
}
