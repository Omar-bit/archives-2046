import { Component, Suspense, useEffect, useMemo, useRef, useState } from "react";
import SkyDome from "./SkyDome.jsx";
import { useFrame } from "@react-three/fiber";
import { Billboard, Sky, Sparkles, Stars, Text, useGLTF } from "@react-three/drei";
import { surface } from "./textures.js";
import { ERA_CULTURE, KINDS } from "../game/eraCulture.js";
import { DISCOVERY_FOOTAGE, mediaUrl } from "../game/footage.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";
import { EXPEDITIONS, expeditionOrigin, expeditionPoint } from "@shared/expeditions.js";
import { Interiors } from "./Interiors.jsx";
import { Drivable, Traffic, RoadSigns } from "./Cars.jsx";
import { roomCenterZ } from "@shared/game.js";
import { useStore } from "../state/store.js";
import { playerPos } from "./targets.js";
import { PhysBody } from "./Physics.jsx";
import { lipLevel } from "./lipsync.js";
import { makeRig, animateRig } from "./charAnim.js";
import { npcIdOf } from "../ui/npcChatOpen.js";

const FONT = "/fonts/inter-400.woff";
const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), fwd = new THREE.Vector3();
const TITLE = "/fonts/orbitron-700.woff";
// each era has two homes you can enter: doors on the street side of the first building on each side
function eraDoors(era) {
  const [x, z] = expeditionPoint(era, [-20, -19]), [x2, z2] = expeditionPoint(era, [20, 5]);
  return [{ key: `era-${era}`, x: x + 0.3, z, floor: 0, frame: true, center: expeditionPoint(era, [0, -150]), out: [x + 1.5, z], outYaw: -Math.PI / 2 },
    { key: `era-${era}b`, x: x2 - 0.3, z: z2, floor: 0, frame: true, center: expeditionPoint(era, [30, -150]), out: [x2 - 1.5, z2], outYaw: Math.PI / 2 }];
}
const DRIVE_PAINT = ["#0ea5e9", "#facc15", "#34d399", "#b45309"];
export const BUILDING_SLOTS = [[-27, -19, 0], [-27, 5, 0], [27, -19, Math.PI], [27, 5, Math.PI], [-13, -34, 0], [13, -34, 0]];

// A failed optional model must never prevent the level or its interactions from loading.
export class ModelBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function Model({ name, height = 1.8, character = false, talking = false, speakerId = null, walk = 0 }) {
  const { scene } = useGLTF(`/models/${name}.glb`);
  const { object, scale, offset, bones, mouth, rig } = useMemo(() => {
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
    // A mouth for lip-sync, glued to the Head bone in front of the face (the models face +z)
    let mouth = null;
    const headBone = bones.Head?.node;
    let headMesh = null;
    if (character && speakerId) object.traverse((o) => { if (!headMesh && /_Head$/.test(o.name)) headMesh = o; });
    if (headBone && headMesh) {
      const hb = new THREE.Box3().setFromObject(headMesh), hs = hb.getSize(new THREE.Vector3()), hc = hb.getCenter(new THREE.Vector3());
      const w = hs.x * 0.2;
      mouth = new THREE.Group();
      const inner = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 20), new THREE.MeshBasicMaterial({ color: "#2a0f0f" }));
      const lipTop = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, w * 0.12, w * 0.1), new THREE.MeshStandardMaterial({ color: "#8a4a3c", roughness: 0.7 }));
      const lipBot = lipTop.clone();
      inner.name = "inner"; lipTop.name = "lipTop"; lipBot.name = "lipBot";
      mouth.add(inner, lipTop, lipBot);
      // find the skin surface at mouth height (the hat brim or hair may stick out further)
      const my = hb.min.y + hs.y * 0.24;
      const hit = new THREE.Raycaster(new THREE.Vector3(hc.x, my, hb.max.z + 1), new THREE.Vector3(0, 0, -1)).intersectObject(headMesh, true)[0];
      mouth.position.set(hc.x, my, (hit ? hit.point.z : hc.z + hs.z * 0.4) + hs.z * 0.01);
      object.add(mouth); object.updateMatrixWorld(true);
      headBone.attach(mouth);
      mouth.userData.w = w;
    }
    const rig = character ? makeRig(object) : null;
    return { object, scale, offset: [-center.x * scale, -box.min.y * scale, -center.z * scale], bones, mouth, rig };
  }, [scene, height, character, speakerId]);
  const mouthOpen = useRef(0), animState = useRef({}), walkRef = useRef(walk);
  walkRef.current = walk;
  const seed = useMemo(() => Math.random() * 10, []);
  const reduced = useStore((s) => s.settings.reducedMotion);
  useFrame(({ clock }, dt) => {
    if (!character) return;
    const t = reduced ? 0 : clock.elapsedTime;
    let speaking = 0;
    if (mouth) {
      const want = lipLevel(speakerId);
      mouthOpen.current += (want - mouthOpen.current) * Math.min(1, dt * 22);
      const o = mouthOpen.current, w = mouth.userData.w;
      const inner = mouth.children[0], top = mouth.children[1], bot = mouth.children[2];
      inner.scale.set(1 - o * 0.25, 0.08 + o * 0.9, 1);
      top.position.y = w * (0.04 + o * 0.42); bot.position.y = -w * (0.04 + o * 0.42);
      speaking = o;
    }
    talking = talking || speaking > 0.02;
    if (rig) {
      // where is the player relative to this character? (head tracking)
      object.getWorldPosition(wp); object.getWorldQuaternion(wq);
      const dx = playerPos.x - wp.x, dz = playerPos.z - wp.z, d = Math.hypot(dx, dz);
      fwd.set(0, 0, 1).applyQuaternion(wq);
      const rel = Math.atan2(dx, dz) - Math.atan2(fwd.x, fwd.z);
      const near = d < 7;
      animateRig(rig, animState.current, { t, dt, walk: typeof walkRef.current === "function" ? walkRef.current() : walkRef.current, talk: speaking, talking,
        lookYaw: near ? Math.atan2(Math.sin(rel), Math.cos(rel)) : 0, lookPitch: near ? Math.atan2((playerPos.y || 0) + 1.6 - 1.65, d) : 0, seed, reduced });
      return;
    }
    for (const [name, b] of Object.entries(bones)) {
      b.node.rotation.copy(b.rotation);
      if (/UpperArm/.test(name)) b.node.rotateZ(Math.sin(t * 1.8) * (talking ? 0.18 : 0.02));
      if (/LowerArm/.test(name)) b.node.rotateX(-0.12 - (talking ? 0.25 + Math.sin(t * 2) * 0.12 : 0));
      if (name === "Head") { b.node.rotateY(Math.sin(t * 0.7) * 0.09); if (speaking) b.node.rotateX(-speaking * 0.06 + Math.sin(t * 3.1) * 0.025); }
    }
  });
  return <group position={offset} scale={scale}><primitive object={object} /></group>;
}

export function FallbackPerson({ color }) {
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
        <Model name={npc.model} character height={1.85} talking={talking} speakerId={npcIdOf(npc.name)} />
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
    <Billboard position={[0, 3.55, 0]}><Text font={FONT} fontSize={0.14} color="white">{game.expeditions[i].completed ? "MISSION ACCOMPLIE · REVISITER" : e.title}</Text></Billboard>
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
    {active && <><mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}><ringGeometry args={[1.5, 1.6, 48]} /><meshBasicMaterial color={color} /></mesh></>}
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
  const high = useStore((s) => s.settings.quality !== "low");
  const next = !progress.started ? def.npcs[0].pos : progress.completed ? [0, 29] : def.tasks.find((t) => !progress.tasks.includes(t.id))?.pos || def.npcs[0].pos;
  const doors = useMemo(() => eraDoors(era), [era]);
  return <>
  <RoadProps era={era} origin={origin} />
  <Interiors list={doors} />
  <Drivable id={`era-${era}`} at={expeditionPoint(era, DRIVE_SPOT)} yaw={0} color={DRIVE_PAINT[era]} ev={era === 2} night={night} />
  <Traffic era={era} origin={origin} />
  <RoadSigns era={era} origin={origin} />
  <group position={[origin[0], 0, origin[1]]}>
    <mesh position={[next[0], 4, next[1]]} rotation-x={Math.PI}><coneGeometry args={[0.35, 0.8, 4]} /><meshStandardMaterial color="#ffdc8b" emissive="#ffcc7e" emissiveIntensity={1.5} /></mesh>
    <hemisphereLight args={[night ? "#93add3" : "#fff4dc", "#434c43", night ? 1.3 : 2]} />
    <directionalLight position={[22, 35, 15]} intensity={night ? 1.1 : 3.2} color={night ? "#9ebce3" : "#ffe1b0"} castShadow={high} shadow-mapSize={[1536, 1536]} shadow-camera-left={-45} shadow-camera-right={45} shadow-camera-top={45} shadow-camera-bottom={-45} shadow-camera-far={100} shadow-bias={-0.0005} />
    {!night && <SkyDome sunPosition={era === 2 ? [40, 9, -60] : [30, 45, 20]} turbidity={era === 2 ? 9 : 5} rayleigh={era === 2 ? 3 : 1.2} mieCoefficient={0.006} mieDirectionalG={0.85} />}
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
    <EraLife era={era} />
    <EraStreet era={era} />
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
    ...ERA_CULTURE[era].discoveries.map((d) => box(d.pos[0], d.pos[1], 1, 1, 1)),
    ...carSpots().map(([cx, cz]) => box(cx, cz, 1.9, 4.3, 1.5)),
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
  eraDiscoveryTargets(era, add);
  add([0, 29], { type: "return", id: "return", era, label: "Revenir aux archives" });
  return best;
}

// ── Living the era: discoveries to inspect and passers-by with the mood of the time ──
const DISC_PROPS = {
  phone: ({ c }) => <group position={[0, 1.15, 0]} rotation-x={-0.3}><Box position={[0, 0, 0]} size={[0.36, 0.7, 0.05]} color="#111827" /><Box position={[0, 0, 0.03]} size={[0.32, 0.6, 0.01]} color={c} emissive={c} /></group>,
  screen: ({ c }) => <group position={[0, 1.5, 0]}><Box size={[1.6, 0.95, 0.08]} color="#0f172a" /><Box position={[0, 0, 0.05]} size={[1.48, 0.83, 0.01]} color={c} emissive={c} /><Box position={[0, -0.75, 0]} size={[0.1, 0.6, 0.1]} color="#334155" /></group>,
  bust: ({ c }) => <group position={[0, 1.05, 0]}><mesh position={[0, 0.45, 0]} castShadow><sphereGeometry args={[0.2, 20, 16]} /><meshStandardMaterial color="#d6d3d1" roughness={0.35} metalness={0.1} /></mesh><mesh position={[0, 0.15, 0]} castShadow><cylinderGeometry args={[0.16, 0.3, 0.35, 20]} /><meshStandardMaterial color="#d6d3d1" roughness={0.35} /></mesh><mesh position={[0, -0.04, 0]}><torusGeometry args={[0.33, 0.02, 8, 32]} /><meshStandardMaterial color={c} emissive={c} emissiveIntensity={1.5} /></mesh></group>,
  rover: ({ c }) => <group position={[0, 1.05, 0]}><Box position={[0, 0.15, 0]} size={[0.7, 0.2, 0.5]} color="#e5e7eb" />{[-0.3, 0, 0.3].flatMap((x) => [-0.28, 0.28].map((z) => <mesh key={`${x}${z}`} position={[x, 0, z]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.08, 0.08, 0.06, 12]} /><meshStandardMaterial color="#1f2937" /></mesh>))}<Box position={[0.2, 0.45, 0]} size={[0.05, 0.4, 0.05]} color="#9ca3af" /><Box position={[0.2, 0.68, 0]} size={[0.16, 0.1, 0.1]} color={c} emissive={c} /></group>,
  kiosk: ({ c }) => <group><Box position={[0, 1.4, 0]} size={[1.3, 2.8, 0.25]} color="#1f2937" /><Box position={[0, 1.6, 0.14]} size={[1.1, 1.7, 0.02]} color="#f5f5f4" /><Box position={[0, 2.25, 0.16]} size={[1.0, 0.3, 0.01]} color={c} emissive={c} /><Box position={[0, 1.3, 0.16]} size={[0.8, 0.9, 0.01]} color="#d6d3d1" /></group>,
  dish: ({ c }) => <group position={[0, 1.1, 0]}><mesh rotation-x={-0.9} castShadow><sphereGeometry args={[0.55, 24, 12, 0, Math.PI * 2, 0, 0.9]} /><meshStandardMaterial color="#e5e7eb" side={THREE.DoubleSide} metalness={0.4} roughness={0.3} /></mesh><Box position={[0, 0.2, 0.2]} size={[0.04, 0.5, 0.04]} color={c} emissive={c} /></group>,
  workbench: ({ c }) => <group><Box position={[0, 0.9, 0]} size={[1.6, 0.08, 0.8]} color="#92400e" />{[-0.7, 0.7].map((x) => <Box key={x} position={[x, 0.45, 0]} size={[0.08, 0.9, 0.7]} color="#78350f" />)}<Box position={[-0.3, 1.05, 0]} size={[0.3, 0.22, 0.25]} color="#64748b" /><mesh position={[0.35, 1.08, 0]}><torusGeometry args={[0.14, 0.03, 8, 20]} /><meshStandardMaterial color={c} emissive={c} /></mesh></group>,
  panel: ({ c }) => <group><Box position={[0, 1.1, 0]} size={[1.5, 0.05, 1]} color="#1e3a8a" rotation-x={-0.5} /><Box position={[0, 0.55, 0.3]} size={[0.06, 1.1, 0.06]} color="#475569" /><Box position={[0, 0.25, -0.4]} size={[0.8, 0.5, 0.4]} color="#334155" /><Box position={[0, 0.3, -0.19]} size={[0.5, 0.08, 0.01]} color={c} emissive={c} /></group>,
  pot: ({ c }) => <group>{[-0.45, 0, 0.45].map((x) => <group key={x} position={[x, 0, 0]}><mesh position={[0, 0.25, 0]}><cylinderGeometry args={[0.2, 0.15, 0.5, 12]} /><meshStandardMaterial color="#9a6b4b" /></mesh><mesh position={[0, 0.65, 0]}><icosahedronGeometry args={[0.28, 0]} /><meshStandardMaterial color="#3f6212" /></mesh><mesh position={[0.1, 0.75, 0.15]}><sphereGeometry args={[0.06, 8, 6]} /><meshStandardMaterial color="#dc2626" /></mesh></group>)}<Box position={[0, 1.4, -0.3]} size={[0.5, 0.25, 0.02]} color={c} emissive={c} /></group>,
  radio: ({ c }) => <group position={[0, 0.9, 0]}><Box size={[0.8, 0.45, 0.4]} color="#3f3f46" /><Box position={[-0.15, 0.02, 0.21]} size={[0.35, 0.2, 0.01]} color={c} emissive={c} /><Box position={[0.3, 0.5, 0]} size={[0.02, 0.6, 0.02]} color="#a1a1aa" /></group>,
  books: ({ c }) => <group><Box position={[0, 1, 0]} size={[1.4, 2, 0.4]} color="#57534e" />{[0.4, 0.9, 1.4].map((y) => Array.from({ length: 9 }, (_, n) => <Box key={`${y}${n}`} position={[-0.6 + n * 0.15, y + 0.1, 0.12]} size={[0.11, 0.32, 0.2]} color={["#b91c1c", "#1d4ed8", "#ca8a04", "#15803d", c][n % 5]} />))}</group>,
  crate: ({ c }) => <group>{[[0, 0.3], [0.65, 0.3], [0.32, 0.9]].map(([x, y]) => <Box key={`${x}${y}`} position={[x - 0.3, y, 0]} size={[0.6, 0.6, 0.6]} color="#a16207" />)}<Box position={[0, 1.3, 0.31]} size={[0.5, 0.15, 0.01]} color={c} emissive={c} /></group>
};

// A real archive photo as a lit exhibition panel in the street (skipped if it can't load)
const photoCache = new Map();
function useRemotePhoto(url) {
  const [tex, setTex] = useState(() => photoCache.get(url) || null);
  useEffect(() => {
    if (!url || photoCache.has(url)) return;
    let live = true;
    const loader = new THREE.TextureLoader(); loader.setCrossOrigin("anonymous");
    loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; photoCache.set(url, t); if (live) setTex(t); }, undefined, () => {});
    return () => { live = false; };
  }, [url]);
  return tex;
}
function PhotoPanel({ file, color }) {
  const tex = useRemotePhoto(file ? mediaUrl(file, 640) : null);
  if (!tex) return null;
  const a = tex.image ? tex.image.width / tex.image.height : 1.5, h = 1.35, w = Math.min(2.6, h * a);
  return <group position={[0, 2.45, -0.75]}>
    <mesh position={[0, 0, -0.03]}><boxGeometry args={[w + 0.12, h + 0.12, 0.05]} /><meshStandardMaterial color="#111827" metalness={0.6} roughness={0.3} /></mesh>
    <mesh><planeGeometry args={[w, h]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
    <mesh position={[0, -h / 2 - 0.07, 0.01]}><boxGeometry args={[w + 0.12, 0.03, 0.02]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} /></mesh>
    <Box position={[0, -1.6, -0.03]} size={[0.08, 1.8, 0.08]} color="#374151" />
  </group>;
}

function Discovery({ d, era, seen }) {
  const k = KINDS[d.kind], P = DISC_PROPS[d.prop] || DISC_PROPS.kiosk;
  const near = useStore((s) => s.nearTarget?.id === `disc-${era}-${d.id}`);
  const ring = useRef();
  useFrame(({ clock }) => { if (ring.current && !seen) ring.current.material.opacity = 0.35 + Math.sin(clock.elapsedTime * 3) * 0.2; });
  return <group position={[d.pos[0], 0, d.pos[1]]} rotation-y={Math.atan2(-d.pos[0], -d.pos[1])}>
    {d.prop !== "kiosk" && d.prop !== "books" && d.prop !== "workbench" && d.prop !== "crate" && d.prop !== "pot" && <Box position={[0, 0.5, 0]} size={[0.9, 1, 0.9]} color="#e7e5e4" />}
    <P c={k.color} />
    <PhotoPanel file={(DISCOVERY_FOOTAGE[`${era}:${d.id}`] || []).find((x) => x.type === "image")?.file} color={k.color} />
    <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.03, 0]}><ringGeometry args={[1.15, 1.3, 40]} /><meshBasicMaterial color={k.color} transparent opacity={seen ? 0.15 : 0.5} /></mesh>
    <Billboard position={[0, 3.55, 0]}>
      <Text font={FONT} fontSize={0.15} color={k.color} outlineWidth={0.014} outlineColor="#101a25">{k.label.toUpperCase()}{seen ? "  |  DÉCOUVERT" : ""}</Text>
      <Text font={FONT} position={[0, -0.24, 0]} fontSize={0.19} color="white" outlineWidth={0.016} outlineColor="#101a25">{near ? `E  |  ${d.title}` : seen ? d.title : "?"}</Text>
    </Billboard>
  </group>;
}

const CROWD_MODELS = ["scientist", "engineer", "astronomer", "archivist"];
function Passerby({ era, index, line, color }) {
  const g = useRef(), said = useRef(false), clockT = useRef(0), pace = useRef(0), yawR = useRef(0);
  const reduced = useStore((s) => s.settings.reducedMotion);
  const side = index % 2 ? -1 : 1, x = side * (9.6 + (index % 3) * 0.6), speed = 0.5 + (index % 3) * 0.12, phase = index * 1.7;
  useFrame((_, dt) => {
    if (!g.current) return;
    const [ox, oz] = expeditionOrigin(era), cur = g.current.position;
    const d = Math.hypot(playerPos.x - ox - cur.x, playerPos.z - oz - cur.z);
    // walk the pavement; slow down and stop to face the player when they come close
    const want = reduced || d < 3 ? 0 : 1;
    pace.current += (want - pace.current) * Math.min(1, dt * 3);
    clockT.current += dt * pace.current;
    const t = reduced ? phase : clockT.current * speed / 26 + phase;
    const u = (t % 2 + 2) % 2, z = -26 + (u < 1 ? u : 2 - u) * 52, dir = u < 1 ? 1 : -1;
    g.current.position.set(x, 0, z);
    const dx = playerPos.x - ox - x, dz = playerPos.z - oz - z;
    const wantYaw = d < 3 ? Math.atan2(dx, dz) : dir > 0 ? 0 : Math.PI;
    yawR.current += Math.atan2(Math.sin(wantYaw - yawR.current), Math.cos(wantYaw - yawR.current)) * Math.min(1, dt * 5);
    g.current.rotation.y = yawR.current;
    if (d < 2.6 && !said.current && !useStore.getState().cinematic) {
      said.current = true;
      useStore.getState().say(line, `Passant·e, ${EXPEDITIONS[era].year}`, null, { append: true, mood: "warm", source: "script" });
    }
    if (d > 8) said.current = false;
  });
  return <group ref={g}>
    <ModelBoundary fallback={<FallbackPerson color={color} />}><Suspense fallback={<FallbackPerson color={color} />}>
      <Model name={CROWD_MODELS[(index + era) % 4]} character height={1.7 + (index % 3) * 0.08} walk={() => pace.current * speed * 2} />
    </Suspense></ModelBoundary>
  </group>;
}

export function EraLife({ era }) {
  const c = ERA_CULTURE[era];
  const seen = useStore((s) => s.career.culture || []);
  return <>
    {c.discoveries.map((d) => <Discovery key={d.id} d={d} era={era} seen={seen.includes(`${era}:${d.id}`)} />)}
    {c.crowd.map((line, i) => <Passerby key={i} era={era} index={i} line={line} color={EXPEDITIONS[era].color} />)}
  </>;
}

export function eraDiscoveryTargets(era, add) {
  for (const d of ERA_CULTURE[era].discoveries) add(d.pos, { type: "discovery", id: `disc-${era}-${d.id}`, era, discovery: d.id, label: `Découvrir : ${d.title}` });
}

// ── Era street dressing: what makes the street look like its year ──
const CAR_Z = [-31, -14, -6, 4, 12, 21];
// spot 3 is the car you can drive (Cars.jsx); the others stay parked
const DRIVE_SPOT = [-4.4, 4];
export const carSpots = () => CAR_Z.map((z, i) => [i % 2 ? -4.4 : 4.4, z]).filter((_, i) => i !== 3);
const PAINT = [["#dc2626", "#e5e7eb", "#1e3a8a", "#525252", "#f59e0b", "#0f766e"], ["#1f2937", "#6b7280", "#7f1d1d", "#1e3a8a", "#e5e7eb", "#374151"],
  ["#f8fafc", "#a7f3d0", "#bae6fd", "#fde68a", "#f8fafc", "#c4b5fd"], ["#78716c", "#57534e", "#a8a29e", "#44403c", "#78716c", "#57534e"]];

function Car({ era, i, x, z }) {
  const c = PAINT[era][i], ev = era === 2, wreck = era === 3;
  const body = useMemo(() => new THREE.MeshStandardMaterial({ color: c, metalness: wreck ? 0.1 : 0.75, roughness: wreck ? 0.95 : 0.28 }), [c, wreck]);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: wreck ? "#3f3f46" : "#0b1220", metalness: 0.9, roughness: 0.05 }), [wreck]);
  return <group position={[x, wreck ? -0.05 : 0, z]} rotation={[0, x > 0 ? 0 : Math.PI, wreck ? (i % 2 ? 0.06 : -0.05) : 0]}>
    <mesh position={[0, 0.55, 0]} material={body} castShadow><boxGeometry args={[1.8, 0.62, 4.2]} /></mesh>
    <mesh position={[0, 1.05, ev ? 0 : -0.25]} material={body} castShadow><boxGeometry args={[1.62, 0.5, ev ? 2.8 : 2.2]} /></mesh>
    <mesh position={[0, 1.06, ev ? 0 : -0.25]} material={glass}><boxGeometry args={[1.64, 0.4, ev ? 2.7 : 2.1]} /></mesh>
    {[-1.35, 1.35].flatMap((wz) => [-0.88, 0.88].map((wx) => <mesh key={`${wx}${wz}`} position={[wx, 0.34, wz]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.34, 0.34, 0.24, 16]} /><meshStandardMaterial color="#111" roughness={0.9} /></mesh>))}
    {!wreck && [-0.6, 0.6].map((hx) => <mesh key={hx} position={[hx, 0.62, 2.11]}><boxGeometry args={[0.36, 0.14, 0.02]} /><meshStandardMaterial color="#fff" emissive={ev ? "#bae6fd" : "#fef3c7"} emissiveIntensity={era === 1 ? 2 : 0.6} /></mesh>)}
    {!wreck && [-0.6, 0.6].map((hx) => <mesh key={`t${hx}`} position={[hx, 0.66, -2.11]}><boxGeometry args={[0.4, 0.12, 0.02]} /><meshStandardMaterial color="#b91c1c" emissive="#ef4444" emissiveIntensity={era === 1 ? 1.5 : 0.4} /></mesh>)}
    {ev && <group position={[x > 0 ? 1.4 : 1.4, 0, 0]}><Box position={[0, 0.7, 0]} size={[0.3, 1.4, 0.3]} color="#e2e8f0" /><Box position={[0, 1.1, 0.16]} size={[0.2, 0.3, 0.01]} color="#22c55e" emissive="#22c55e" /></group>}
    {wreck && <mesh position={[0, 1.32, -0.25]}><boxGeometry args={[1.5, 0.04, 2]} /><meshStandardMaterial color="#a8a29e" roughness={1} /></mesh>}
  </group>;
}

function Skyline({ era }) {
  const ref = useRef();
  const count = 70;
  useEffect(() => {
    const m = new THREE.Matrix4(), col = new THREE.Color(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    let seed = 11 + era * 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r() * 0.05, d = 62 + r() * 18;
      const h = era === 3 ? 4 + r() * 12 : era === 2 ? 8 + r() * 30 : 6 + r() * 22;
      s.set(5 + r() * 7, h, 5 + r() * 7); p.set(Math.sin(a) * d, h / 2, Math.cos(a) * d);
      m.compose(p, q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), s);
      ref.current.setMatrixAt(i, m);
      col.set(era === 1 ? "#1e293b" : era === 3 ? "#4b4a46" : era === 2 ? "#cbd5c0" : "#8b95a1").offsetHSL(0, 0, (r() - 0.5) * 0.12);
      ref.current.setColorAt(i, col);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [era]);
  return <instancedMesh ref={ref} args={[null, null, count]} frustumCulled={false}>
    <boxGeometry args={[1, 1, 1]} />
    <meshStandardMaterial roughness={0.9} emissive={era === 1 ? "#fde68a" : "#000"} emissiveIntensity={era === 1 ? 0.06 : 0} />
  </instancedMesh>;
}

function Bench({ position, rotation = 0 }) {
  return <group position={position} rotation-y={rotation}>
    <Box position={[0, 0.45, 0]} size={[1.8, 0.08, 0.5]} color="#7c4a21" />
    <Box position={[0, 0.8, -0.22]} size={[1.8, 0.4, 0.06]} color="#7c4a21" />
    {[-0.75, 0.75].map((x) => <Box key={x} position={[x, 0.22, 0]} size={[0.08, 0.45, 0.45]} color="#27272a" />)}
  </group>;
}

export function EraStreet({ era }) {
  return <>
    <Skyline era={era} />
    {carSpots().map(([x, z], i) => <Car key={i} era={era} i={i} x={x} z={z} />)}
    {[[-10, -24], [10, 3], [-10, 26], [10, -30]].map(([x, z], i) => <Bench key={i} position={[x, 0.16, z]} rotation={x > 0 ? -Math.PI / 2 : Math.PI / 2} />)}
    {era === 0 && <group position={[9.6, 0.16, 0]}>{/* bus shelter with an ad screen */}
      <Box position={[0, 1.3, 0]} size={[0.06, 2.6, 3]} color="#9ca3af" /><Box position={[-0.6, 2.62, 0]} size={[1.4, 0.08, 3.2]} color="#374151" />
      <Box position={[0.05, 1.5, 0]} size={[0.02, 1.4, 1]} color="#38bdf8" emissive="#38bdf8" /></group>}
    {era === 2 && <group position={[0, 0, 0]}>{/* bike lanes + planters */}
      {[-1, 1].map((s) => <mesh key={s} rotation-x={-Math.PI / 2} position={[s * 3, 0.018, 0]}><planeGeometry args={[1.3, 74]} /><meshStandardMaterial color="#15803d" roughness={0.9} /></mesh>)}
      {[-18, -2, 14].map((z) => [-1, 1].map((s) => <group key={`${z}${s}`} position={[s * 9.8, 0.16, z]}><Box position={[0, 0.3, 0]} size={[1, 0.6, 2]} color="#a16207" /><mesh position={[0, 0.9, 0]}><icosahedronGeometry args={[0.7, 0]} /><meshStandardMaterial color="#4d7c0f" /></mesh></group>))}
    </group>}
    {era === 3 && <group>{/* sandbags, tents, a fire pit */}
      {[[-12, -28], [10, 18]].map(([x, z], i) => <group key={i} position={[x, 0.16, z]}>
        <mesh position={[0, 0.9, 0]} rotation-y={Math.PI / 4}><coneGeometry args={[1.5, 1.8, 4]} /><meshStandardMaterial color={i ? "#65a30d" : "#ea580c"} roughness={0.95} /></mesh></group>)}
      {Array.from({ length: 8 }, (_, n) => <mesh key={n} position={[-3 + n * 0.75, 0.2, -16]}><capsuleGeometry args={[0.2, 0.4, 4, 8]} /><meshStandardMaterial color="#a8956b" roughness={1} /></mesh>)}
      <group position={[-9.6, 0.16, 2]}><mesh><cylinderGeometry args={[0.6, 0.7, 0.3, 12]} /><meshStandardMaterial color="#44403c" /></mesh><mesh position={[0, 0.45, 0]}><coneGeometry args={[0.35, 0.8, 8]} /><meshBasicMaterial color="#fb923c" /></mesh></group>
    </group>}
  </>;
}
