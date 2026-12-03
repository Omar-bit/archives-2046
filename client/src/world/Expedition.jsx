import { Component, Suspense, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Sky, Sparkles, Stars, Text, useGLTF } from "@react-three/drei";
import { surface } from "./textures.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";
import { EXPEDITIONS, expeditionOrigin, expeditionPoint } from "@shared/expeditions.js";
import { roomCenterZ } from "@shared/game.js";
import { useStore } from "../state/store.js";
import { playerPos } from "./targets.js";
import { PhysBody } from "./Physics.jsx";

const FONT = "/fonts/inter-400.woff";
const TITLE = "/fonts/orbitron-700.woff";
export const BUILDING_SLOTS = [[-27, -19, 0], [-27, 5, 0], [27, -19, Math.PI], [27, 5, Math.PI], [-13, -34, 0], [13, -34, 0]];

// A failed optional model must never prevent the level or its interactions from loading.
class ModelBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function Model({ name, height = 1.8, character = false, talking = false }) {
  const { scene } = useGLTF(`/models/${name}.glb`);
  const { object, scale, offset, bones } = useMemo(() => {
    const object = clone(scene);
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object), size = box.getSize(new THREE.Vector3());
    const scale = height / Math.max(size.y, 0.01);
    const center = box.getCenter(new THREE.Vector3());
    const bones = {};
    // Convert the source T-pose into a relaxed stance in the parent's coordinate
    // system. Imported skeletons do not share a common local rotation axis.
    object.traverse((o) => {
      if (!o.isBone || !/^UpperArm[._]?[LR]$/.test(o.name)) return;
      const child = o.children.find((c) => c.isBone);
      if (!child) return;
      const parentRotation = o.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      const down = new THREE.Vector3(o.name.endsWith("L") ? 0.12 : -0.12, -1, 0.05).normalize().applyQuaternion(parentRotation);
      o.quaternion.setFromUnitVectors(child.position.clone().normalize(), down);
      o.updateMatrixWorld(true);
    });
    object.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
      if (o.isBone && /Head$|UpperArm[._]?[LR]$|LowerArm[._]?[LR]$/.test(o.name)) bones[o.name] = { node: o, rotation: o.rotation.clone() };
    });
    return { object, scale, offset: [-center.x * scale, -box.min.y * scale, -center.z * scale], bones };
  }, [scene, height]);
  const reduced = useStore((s) => s.settings.reducedMotion);
  useFrame(({ clock }) => {
    if (!character) return;
    const t = reduced ? 0 : clock.elapsedTime;
    for (const [name, b] of Object.entries(bones)) {
      b.node.rotation.copy(b.rotation);
      if (/UpperArm/.test(name)) b.node.rotateZ(Math.sin(t * 1.8) * (talking ? 0.18 : 0.02));
      if (/LowerArm/.test(name)) b.node.rotateX(-0.12 - (talking ? 0.25 + Math.sin(t * 2) * 0.12 : 0));
      if (name === "Head") b.node.rotateY(Math.sin(t * 0.7) * 0.09);
    }
  });
  return <group position={offset} scale={scale}><primitive object={object} /></group>;
}

function FallbackPerson({ color }) {
  return <group><mesh position={[0, 1, 0]}><capsuleGeometry args={[0.26, 1, 8, 12]} /><meshStandardMaterial color={color} /></mesh><mesh position={[0, 1.8, 0]}><sphereGeometry args={[0.22, 16, 12]} /><meshStandardMaterial color="#bd9276" /></mesh></group>;
}

export function Npc({ npc, color, era, index, position }) {
  const group = useRef();
  const talking = useStore((s) => s.encounter?.era === era && s.encounter?.npc === index);
  const near = useStore((s) => s.nearTarget?.id === `npc-${era}-${index}`);
  const reduced = useStore((s) => s.settings.reducedMotion);
  useFrame((_, dt) => {
    if (!group.current || reduced) return;
    const [ox, oz] = expeditionOrigin(era);
    const target = Math.atan2(playerPos.x - ox - position[0], playerPos.z - oz - position[2]);
    const d = Math.hypot(playerPos.x - ox - position[0], playerPos.z - oz - position[2]);
    if (d < 12) group.current.rotation.y += Math.atan2(Math.sin(target - group.current.rotation.y), Math.cos(target - group.current.rotation.y)) * Math.min(1, dt * 3);
  });
  return <group position={position}>
    <group ref={group}>
      <ModelBoundary fallback={<FallbackPerson color={color} />}><Suspense fallback={<FallbackPerson color={color} />}>
        <Model name={npc.model} character height={1.85} talking={talking} />
      </Suspense></ModelBoundary>
    </group>
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.025, 0]}><ringGeometry args={[0.6, 0.66, 32]} /><meshBasicMaterial color={color} transparent opacity={near ? 0.8 : 0.25} /></mesh>
    <Billboard position={[0, 2.4, 0]}>
      <Text font={FONT} fontSize={0.18} color="white" outlineWidth={0.018} outlineColor="#101a25">{npc.name}</Text>
      <Text font={FONT} position={[0, -0.27, 0]} fontSize={0.12} color={color} outlineWidth={0.012} outlineColor="#101a25">{near ? "E · PARLER" : index === 0 ? "CONTACT DE MISSION" : "TÉMOIN DE L'ÉPOQUE"}</Text>
    </Billboard>
  </group>;
}

export function EraPortals() {
  const game = useStore((s) => s.game);
  return EXPEDITIONS.map((e, i) => <group key={i} position={[3, 0, roomCenterZ(i) + 8]}>
    <mesh position={[0, 1.7, 0]}><torusGeometry args={[1.4, 0.09, 12, 64]} /><meshStandardMaterial color={e.color} emissive={e.color} emissiveIntensity={2} /></mesh>
    <mesh position={[0, 1.7, 0]}><circleGeometry args={[1.3, 48]} /><meshBasicMaterial color={e.color} transparent opacity={0.15} side={THREE.DoubleSide} /></mesh>
    <Billboard position={[0, 3.5, 0]}><Text font={TITLE} fontSize={0.22} color={e.color}>{e.year} · VIVRE L'ÉPOQUE</Text></Billboard>
    <Billboard position={[0, 3.1, 0]}><Text font={FONT} fontSize={0.14} color="white">{game.expeditions[i].completed ? "MISSION ACCOMPLIE · REVISITER" : e.title}</Text></Billboard>
  </group>);
}

function Box({ position, size, color, emissive, ...rest }) {
  return <mesh position={position} castShadow receiveShadow {...rest}><boxGeometry args={size} /><meshStandardMaterial color={color} roughness={0.78} metalness={0.15} emissive={emissive || "#000000"} emissiveIntensity={emissive ? 0.8 : 0} /></mesh>;
}

function Station({ task, index, progress, color }) {
  const done = progress.tasks.includes(task.id);
  const active = progress.started && index === progress.tasks.length;
  const tint = done ? "#95edb8" : active ? color : "#6b7889";
  return <group position={[task.pos[0], 0, task.pos[1]]}>
    <Box position={[0, 0.6, 0]} size={[1.7, 1.2, 1]} color="#263c49" />
    <mesh position={[0, 1.45, -0.15]} rotation-x={-0.3}><boxGeometry args={[1.65, 0.9, 0.12]} /><meshStandardMaterial color="#172731" /></mesh>
    <mesh position={[0, 1.48, -0.06]} rotation-x={-0.3}><planeGeometry args={[1.4, 0.65]} /><meshStandardMaterial color={tint} emissive={tint} emissiveIntensity={0.55} /></mesh>
    <Billboard position={[0, 2.4, 0]}><Text font={FONT} fontSize={0.18} maxWidth={4} textAlign="center" color={tint} outlineWidth={0.012} outlineColor="#101820">{done ? "✓ " : `${index + 1}. `}{task.title}</Text></Billboard>
    {active && <><mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}><ringGeometry args={[1.5, 1.6, 48]} /><meshBasicMaterial color={color} /></mesh><pointLight color={color} position={[0, 2, 0]} intensity={9} distance={7} /></>}
  </group>;
}

function Landmark({ theme, tasks, color, reduced }) {
  const ring = useRef(), rotor = useRef();
  useFrame(({ clock }, dt) => {
    if (reduced) return;
    if (ring.current) ring.current.rotation.z += dt * (tasks > 1 ? 1.5 : 0.15);
    if (rotor.current) rotor.current.rotation.z += dt * 0.7;
  });
  if (theme === "collider") return <group position={[0, 4.5, -21]}>
    <mesh><torusGeometry args={[3.7, 0.8, 12, 48]} /><meshStandardMaterial color="#697f8b" metalness={0.75} roughness={0.35} /></mesh>
    <mesh ref={ring}><torusGeometry args={[3.1, 0.09, 8, 64]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={tasks > 1 ? 4 : 0.25} /></mesh>
    {Array.from({ length: 12 }, (_, n) => <Box key={n} position={[Math.sin(n * Math.PI / 6) * 3.7, Math.cos(n * Math.PI / 6) * 3.7, 0]} size={[0.5, 0.5, 1.9]} color={n % 2 ? "#ac5b40" : "#d1ad61"} />)}
    {tasks === 3 && <Sparkles count={90} scale={[6, 6, 3]} size={5} speed={reduced ? 0 : 1} color={color} />}
  </group>;
  if (theme === "observatory") return <group position={[0, 0, -23]}>
    <mesh position={[0, 1, 0]}><cylinderGeometry args={[2.4, 3, 2, 20]} /><meshStandardMaterial color="#76899a" /></mesh>
    <group position={[0, 3.6, 0]} rotation-x={-0.5}>
      <mesh rotation-x={Math.PI / 2}><sphereGeometry args={[3.4, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#c1d0da" side={THREE.DoubleSide} metalness={0.65} roughness={0.35} /></mesh>
      <mesh position={[0, 0, 1.8]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.08, 0.08, 4, 8]} /><meshStandardMaterial color="#819cae" /></mesh>
    </group>
    {tasks === 3 && <group position={[0, 18, -15]}><mesh rotation-x={1.1}><torusGeometry args={[5, 0.13, 10, 96]} /><meshBasicMaterial color="#f8c48a" /></mesh><mesh><sphereGeometry args={[3, 32, 24]} /><meshBasicMaterial color="#030308" /></mesh></group>}
  </group>;
  if (theme === "energy") return <group position={[0, 0, -23]}>
    <mesh position={[0, 6, 0]}><cylinderGeometry args={[0.2, 0.45, 12, 12]} /><meshStandardMaterial color="#d9e0d9" /></mesh>
    <group ref={rotor} position={[0, 12, 0.5]}>{[0, 1, 2].map((n) => <group key={n} rotation-z={n * Math.PI * 2 / 3}><Box position={[0, 2.2, 0]} size={[0.45, 4.4, 0.15]} color="#e8eae3" /></group>)}</group>
    {[-12, 12].map((x) => <group key={x} position={[x, 0, 8]}><Box position={[0, 0.7, 0]} size={[5, 0.2, 3]} rotation-x={0.3} color="#1e3956" /><Box position={[0, 0.4, 0]} size={[0.2, 0.8, 0.2]} color="#acb5b9" /></group>)}
  </group>;
  return <group position={[0, 0, -23]}>
    <Box position={[0, 1.3, 0]} size={[7, 2.6, 4]} color="#737457" />
    <mesh position={[0, 3.6, 0]} rotation-y={Math.PI / 4}><coneGeometry args={[5, 2.5, 4]} /><meshStandardMaterial color="#a38e65" /></mesh>
    <Box position={[0, 1.3, 2.05]} size={[1.8, 2.5, 0.08]} color="#17241d" />
    <pointLight position={[0, 2, 3]} intensity={tasks === 3 ? 90 : 15} distance={20} color="#ffbe80" />
    <mesh position={[8, 5, 0]}><cylinderGeometry args={[0.05, 0.1, 10, 6]} /><meshStandardMaterial color="#a7b2b6" /></mesh>
    <Box position={[8, 8, 0]} size={[4, 0.05, 0.05]} color="#bac5c6" />
  </group>;
}

export default function Expedition({ era }) {
  const def = EXPEDITIONS[era];
  const progress = useStore((s) => s.game.expeditions[era]);
  const reduced = useStore((s) => s.settings.reducedMotion);
  const origin = expeditionOrigin(era);
  const night = era === 1 || era === 3;
  const next = !progress.started ? def.npcs[0].pos : progress.completed ? [0, 29] : def.tasks.find((t) => !progress.tasks.includes(t.id))?.pos || def.npcs[0].pos;
  return <>
  <RoadProps era={era} origin={origin} />
  <group position={[origin[0], 0, origin[1]]}>
    <mesh position={[next[0], 4, next[1]]} rotation-x={Math.PI}><coneGeometry args={[0.35, 0.8, 4]} /><meshStandardMaterial color="#ffdc8b" emissive="#ffcc7e" emissiveIntensity={1.5} /></mesh>
    <hemisphereLight args={[night ? "#93add3" : "#fff4dc", "#434c43", night ? 1.3 : 2]} />
    <directionalLight position={[22, 35, 15]} intensity={night ? 1.1 : 3.2} color={night ? "#9ebce3" : "#ffe1b0"} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-45} shadow-camera-right={45} shadow-camera-top={45} shadow-camera-bottom={-45} shadow-camera-far={100} shadow-bias={-0.0005} />
    {!night && <Sky distance={4500} sunPosition={era === 2 ? [40, 9, -60] : [30, 45, 20]} turbidity={era === 2 ? 9 : 5} rayleigh={era === 2 ? 3 : 1.2} mieCoefficient={0.006} mieDirectionalG={0.85} />}
    <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[90, 90]} /><meshStandardMaterial {...surface(era === 3 ? "concrete" : "grass", [22, 22])} color={era === 3 ? "#9a948a" : night ? "#7f8f86" : "#c9d6bf"} roughness={1} /></mesh>
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 0]} receiveShadow><planeGeometry args={[11, 74]} /><meshStandardMaterial {...surface("asphalt", [2.75, 18.5])} color={night ? "#8a9099" : "#c3c6c9"} roughness={0.9} /></mesh>
    {[-1, 1].map((s) => <mesh key={`sw${s}`} rotation-x={-Math.PI / 2} position={[s * 7.6, 0.16, 0]} receiveShadow><planeGeometry args={[3.4, 74]} /><meshStandardMaterial {...surface("pavement", [0.85, 18.5])} roughness={0.95} /></mesh>)}
    {Array.from({ length: 18 }, (_, n) => <mesh key={`ln${n}`} rotation-x={-Math.PI / 2} position={[0, 0.02, -34 + n * 4]}><planeGeometry args={[0.14, 2]} /><meshStandardMaterial color="#e8e2c8" roughness={0.6} /></mesh>)}
    {[-1, 1].map((s) => <Box key={s} position={[s * 5.8, 0.12, 0]} size={[0.35, 0.24, 74]} color="#bec0b6" />)}
    {BUILDING_SLOTS.map(([x, z, rot], n) => <group key={n} position={[x, 0, z]} rotation-y={rot}>
      <ModelBoundary fallback={<Box position={[0, 5, 0]} size={[12, 10, 10]} color="#919a96" />}><Suspense fallback={null}><Model name="building" height={10} /></Suspense></ModelBoundary>
      <Box position={[0, 2, 5.5]} size={[6, 1.5, 0.05]} color={progress.tasks.length > 1 ? "#ffe1a1" : "#253b43"} emissive={progress.tasks.length > 1 ? "#ffcc7e" : null} />
    </group>)}
    {Array.from({ length: 14 }, (_, n) => <group key={n} position={[(n % 2 ? -1 : 1) * (18 + (n % 3) * 7), 0, -30 + Math.floor(n / 2) * 10]}>
      <ModelBoundary fallback={null}><Suspense fallback={null}><Model name="tree" height={5 + n % 3} /></Suspense></ModelBoundary>
    </group>)}
    {[-15, 0, 15].flatMap((z) => [-1, 1].map((side) => <group key={`${z}-${side}`} position={[side * 7, 0, z]}>
      <Box position={[0, 2.5, 0]} size={[0.12, 5, 0.12]} color="#414d52" />
      <Box position={[0, 5, 0]} size={[0.8, 0.12, 0.8]} color="#fff1ce" emissive="#ffd9a4" />
      {night && <pointLight position={[0, 4.5, 0]} intensity={20} distance={12} color="#ffd3a1" />}
    </group>))}
    <Landmark theme={def.theme} tasks={progress.tasks.length} color={def.color} reduced={reduced} />
    {def.tasks.map((task, i) => <Station key={task.id} task={task} index={i} progress={progress} color={def.color} />)}
    {def.npcs.map((npc, i) => <Npc key={npc.name} npc={npc} color={def.color} era={era} index={i} position={[npc.pos[0], 0, npc.pos[1]]} />)}
    <group position={[0, 0, 29]}><mesh position={[0, 1.7, 0]}><torusGeometry args={[1.5, 0.08, 12, 64]} /><meshStandardMaterial color={def.color} emissive={def.color} emissiveIntensity={2} /></mesh><Billboard position={[0, 3.6, 0]}><Text font={FONT} fontSize={0.22} color="white">RETOUR AUX ARCHIVES  |  E</Text></Billboard></group>
    <Billboard position={[0, 7, -10]}><Text font={TITLE} fontSize={0.48} color={def.color} outlineWidth={0.015} outlineColor="#14212b">{def.year}</Text></Billboard>
    {era === 1 && <Stars radius={80} depth={40} count={1500} factor={3} fade speed={reduced ? 0 : 0.2} />}
    {era === 3 && <Sparkles count={80} scale={[60, 12, 60]} position={[0, 5, 0]} size={2} speed={reduced ? 0 : 0.2} color="#e7c79d" />}
  </group></>;
}

// Physical clutter along the road (world coordinates): crates, barrels, pots to kick and shoot.
function RoadProps({ era, origin }) {
  const list = useMemo(() => {
    const out = [], types = ["crate", "barrel", "pot", "canister"];
    for (let n = 0; n < 14; n++) {
      const side = n % 2 ? -1 : 1, z = -26 + n * 4 + (n % 3);
      out.push([types[(n + era) % 4], [origin[0] + side * (6.8 + (n % 3) * 0.5), undefined, origin[1] + z]]);
      if (n % 4 === 0) out.push(["crate", [origin[0] + side * 7.2, 0.96, origin[1] + z]]);
    }
    return out;
  }, [era, origin]);
  return list.map(([type, pos], i) => <PhysBody key={`${era}:${i}`} type={type} pos={pos} color={EXPEDITIONS[era].color} />);
}

export function expeditionColliders(era) {
  const [x, z] = expeditionOrigin(era);
  const box = (cx, cz, w, d, h = 30) => ({ minX: x + cx - w / 2, maxX: x + cx + w / 2, minZ: z + cz - d / 2, maxZ: z + cz + d / 2, h });
  return [box(-40, 0, 2, 80), box(40, 0, 2, 80), box(0, -40, 80, 2), box(0, 40, 80, 2),
    ...BUILDING_SLOTS.map(([bx, bz]) => box(bx, bz, 14, 12, 11)),
    ...EXPEDITIONS[era].tasks.map((t) => box(t.pos[0], t.pos[1], 1.7, 1, 1.9)),
    box(0, -23, 7.5, 5, 8)];
}

export function expeditionTarget(p, era, yaw) {
  const def = EXPEDITIONS[era];
  let best = null, distance = 4;
  const add = (point, target) => {
    const [x, z] = expeditionPoint(era, point), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < distance && (d < 1.5 || (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d > -0.15)) { best = target; distance = d; }
  };
  def.npcs.forEach((npc, i) => add(npc.pos, { type: "encounter", id: `npc-${era}-${i}`, era, npc: i, label: `Parler à ${npc.name}` }));
  def.tasks.forEach((t) => add(t.pos, { type: "encounter", id: t.id, era, taskId: t.id, label: t.title }));
  add([0, 29], { type: "return", id: "return", era, label: "Revenir aux archives" });
  return best;
}
