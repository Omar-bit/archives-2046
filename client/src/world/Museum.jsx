// The museum: built entirely from MUSEUM data + LAYOUT. Add a room or exhibit in shared/museum.js
// and it appears here (and in the accessible visit) automatically.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, Grid } from "@react-three/drei";
import * as THREE from "three";
import { LAYOUT, ROOM_COUNT, exhibitPosition, roomCenterZ, scenePosition, reachableRoom } from "@shared/game.js";
import { MUSEUM, ENDINGS } from "@shared/museum.js";
import { useStore } from "../state/store.js";
import { Artifact } from "./artifacts.jsx";
import { registerTarget, playerPos } from "./targets.js";
import { sceneFor, seg, SCENE_LENGTH } from "./scenes.jsx";
import { dispatch } from "../net/net.js";

export const FONT_TITLE = "/fonts/orbitron-700.woff";
export const FONT_BODY = "/fonts/inter-400.woff";
const { roomW: W, roomD: D, roomH: RH, wallT: T, doorW, doorH } = LAYOUT;

const wallMat = new THREE.MeshStandardMaterial({ color: "#151b2b", roughness: 0.85, metalness: 0.1 });
const floorMat = new THREE.MeshStandardMaterial({ color: "#0a0e18", roughness: 0.45, metalness: 0.3 });
const ceilMat = new THREE.MeshStandardMaterial({ color: "#0c101c", roughness: 1 });
const pedestalMat = new THREE.MeshStandardMaterial({ color: "#1c2336", roughness: 0.4, metalness: 0.6 });

export default function Museum() {
  return (
    <group>
      <EntranceTitle />
      {MUSEUM.rooms.map((room, i) => <Room key={room.id} room={room} index={i} />)}
      {Array.from({ length: ROOM_COUNT - 1 }, (_, i) => <Door key={i} index={i} color={MUSEUM.rooms[i + 1].color} />)}
    </group>
  );
}

function EntranceTitle() {
  return (
    <group position={[0, 3.6, -T / 2 - 0.01]}>
      <Text font={FONT_TITLE} fontSize={0.7} color="#e2e8f0" anchorX="center" position={[0, 0, 0.01]}>
        LES ARCHIVES DE 2046
      </Text>
      <Text font={FONT_BODY} fontSize={0.22} color="#94a3b8" position={[0, -0.6, 0.01]} anchorX="center">
        Le musée des réussites de l'Humanité  |  2006 – 2046
      </Text>
    </group>
  );
}

function Room({ room, index }) {
  const zc = roomCenterZ(index);
  const restored = useStore((s) => s.game.rooms[index].restored);
  const isHall = index === ROOM_COUNT - 1;
  const ending = useStore((s) => (isHall ? s.game.ending : null));
  const lit = restored || isHall;
  const color = ending ? ENDINGS[ending].color : room.color; // the 2046 hall takes the ending's colour
  const segW = (W - doorW) / 2;
  const stripMat = useMemo(() => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5, toneMapped: false }), [color]);
  stripMat.emissiveIntensity = lit ? 2.2 : 0.35;

  return (
    <group>
      <Architecture z={zc} color={color} damaged={index === 3} />
      {/* floor, grid, ceiling */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, zc]} material={floorMat} receiveShadow>
        <planeGeometry args={[W, D]} />
      </mesh>
      <Grid position={[0, 0.01, zc]} args={[W, D]} cellSize={1} cellThickness={0.5} cellColor="#1e293b"
        sectionSize={4} sectionThickness={0.5} sectionColor="#343d46" fadeDistance={30} fadeStrength={1.5} infiniteGrid={false} />
      <mesh rotation-x={Math.PI / 2} position={[0, RH, zc]} material={ceilMat}><planeGeometry args={[W, D]} /></mesh>

      {/* side walls */}
      <mesh position={[-W / 2, RH / 2, zc]} material={wallMat}><boxGeometry args={[T, RH, D]} /></mesh>
      <mesh position={[W / 2, RH / 2, zc]} material={wallMat}><boxGeometry args={[T, RH, D]} /></mesh>

      {/* light strips along the walls */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * (W / 2 - T / 2 - 0.02), RH - 0.4, zc]} material={stripMat}><boxGeometry args={[0.04, 0.06, D - 0.5]} /></mesh>
          <mesh position={[s * (W / 2 - T / 2 - 0.02), 0.15, zc]} material={stripMat}><boxGeometry args={[0.04, 0.03, D - 0.5]} /></mesh>
        </group>
      ))}

      {/* entrance wall (room 0) or far wall with doorway */}
      {index === 0 && <mesh position={[0, RH / 2, 0]} material={wallMat}><boxGeometry args={[W, RH, T]} /></mesh>}
      {(() => {
        const z = -(index + 1) * D;
        if (isHall) return <mesh position={[0, RH / 2, z]} material={wallMat}><boxGeometry args={[W, RH, T]} /></mesh>;
        return (
          <group>
            <mesh position={[-W / 2 + segW / 2, RH / 2, z]} material={wallMat}><boxGeometry args={[segW, RH, T]} /></mesh>
            <mesh position={[W / 2 - segW / 2, RH / 2, z]} material={wallMat}><boxGeometry args={[segW, RH, T]} /></mesh>
            <mesh position={[0, (RH + doorH) / 2, z]} material={wallMat}><boxGeometry args={[doorW, RH - doorH, T]} /></mesh>
          </group>
        );
      })()}

      {/* era title on the far wall, facing the player */}
      <group position={[0, isHall ? 4.2 : 4.6, -(index + 1) * D + T / 2 + 0.02]}>
        <Text font={FONT_TITLE} fontSize={0.5} color={color} anchorX="center" outlineWidth={0.004} outlineColor={color}>
          {room.era}
        </Text>
        <Text font={FONT_BODY} fontSize={0.26} color="#cbd5e1" position={[0, -0.55, 0]} anchorX="center">
          {room.name.toUpperCase()}
        </Text>
      </group>

      <pointLight position={[0, RH - 0.8, zc]} color={lit ? color : "#64748b"} intensity={!lit ? 30 : ending === "DOMINATION" ? 32 : ending ? 75 : 55} distance={28} decay={1.5} />
      {[-1, 1].map((s) => <pointLight key={s} position={[s * (W / 2 - 3), RH - 1, zc]} color={lit ? color : "#94a3b8"} intensity={lit ? 22 : 14} distance={18} decay={1.5} />)}

      {room.exhibits.map((ex, k) => <Exhibit key={ex.id} ex={ex} roomIndex={index} k={k} color={color} roomLit={restored} />)}
      {ending && <Exhibit key={ENDINGS[ending].exhibit.id} ex={ENDINGS[ending].exhibit} roomIndex={index} k={0} color={color} roomLit always />}
      {isHall ? <HallMonument color={color} /> : <MemoryCore roomIndex={index} color={color} restored={restored} />}
    </group>
  );
}

function Exhibit({ ex, roomIndex, k, color, roomLit, always = false }) {
  const [x, , z] = exhibitPosition(roomIndex, k);
  const art = useRef();
  const focused = useStore((s) => s.nearTarget?.id === ex.id || s.aimTarget?.id === `ex:${ex.id}`);
  const reduced = useStore((s) => s.settings.reducedMotion);
  const revived = useStore((s) => always || !!s.game.revived[ex.id]);
  const lit = roomLit || revived;
  // Timeline puzzle (co-op): who holds this memory card
  const holder = useStore((s) => {
    const pz = s.game.rooms[0].puzzle;
    if (roomIndex !== 0 || pz?.status !== "active" || !pz.data || Object.keys(s.players).length < 2) return null;
    const pid = Object.keys(pz.data.hands).find((p) => pz.data.hands[p].includes(ex.id));
    return pid ? (pid === s.myId ? "vous" : s.players[pid]?.name || "?") : null;
  });
  const { mat, accent } = useMemo(() => ({
    mat: new THREE.MeshStandardMaterial({ color: "#e2e8f0", metalness: 0.5, roughness: 0.3, emissive: color, emissiveIntensity: 0.15, transparent: true }),
    accent: new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4, toneMapped: false, transparent: true })
  }), [color]);
  const faceY = x < 0 ? Math.PI / 2 : -Math.PI / 2; // labels face the centre aisle

  // Faded memories are chrono-beam targets: hitting one revives it (and plays its live scene)
  useEffect(() => {
    if (always) return;
    return registerTarget(`ex:${ex.id}`, {
      pos: new THREE.Vector3(x, 1.55, z), radius: 0.65, label: `Raviver : ${ex.title}`,
      enabled: () => {
        const { game } = useStore.getState();
        return !game.revived[ex.id] && roomIndex <= reachableRoom(game);
      },
      hit: () => dispatch({ type: "memory:revive", exhibitId: ex.id })
    });
  }, [ex.id, x, z, roomIndex, always]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (art.current && !reduced) {
      art.current.rotation.y = t * 0.5 + k;
      art.current.position.y = 1.55 + Math.sin(t * 1.3 + k) * 0.05;
    }
    // fading memory: unrevived artifacts flicker as ghosts
    const ghost = lit ? 1 : 0.3 + (reduced ? 0 : Math.abs(Math.sin(t * 3 + k * 7)) * 0.15);
    mat.opacity = accent.opacity = ghost;
    // out-of-order revive (timeline puzzle): flash red
    const wf = useStore.getState().wrongFlash;
    const wrong = wf?.id === ex.id && performance.now() - wf.at < 1200;
    accent.emissive.set(wrong ? "#ef4444" : color);
    accent.emissiveIntensity = wrong ? 3 : focused ? 2.6 : lit ? 1.4 : 0.6;
  });

  return (
    <>
      <group position={[x, 0, z]}>
        <mesh position={[0, 0.5, 0]} material={pedestalMat}><cylinderGeometry args={[0.55, 0.65, 1, 6]} /></mesh>
        <mesh position={[0, 1.01, 0]} rotation-x={-Math.PI / 2} material={accent}><ringGeometry args={[0.42, 0.5, 6]} /></mesh>
        <group ref={art} position={[0, 1.55, 0]}><Artifact shape={ex.shape} mat={mat} accent={accent} /></group>
        <group rotation-y={faceY} position={[x < 0 ? 0.72 : -0.72, 0.62, 0]}>
          <Text font={FONT_TITLE} fontSize={0.2} color={color} anchorX="center" position={[0, 0.2, 0]}>{String(ex.year)}</Text>
          <Text font={FONT_BODY} fontSize={0.15} color="#f1f5f9" anchorX="center" anchorY="top" maxWidth={1.5} textAlign="center">{ex.title}</Text>
          {!lit && <Text font={FONT_BODY} fontSize={0.12} color="#94a3b8" anchorX="center" position={[0, -0.42, 0]}>SOUVENIR EFFACE  |  TIREZ POUR RAVIVER</Text>}
          {!lit && holder && <Text font={FONT_BODY} fontSize={0.13} color={color} anchorX="center" position={[0, -0.6, 0]}>{`Carte tenue par ${holder}`}</Text>}
        </group>
        {focused && <pointLight position={[0, 2.4, 0]} color={color} intensity={6} distance={4} />}
      </group>
      {revived && <LiveScene ex={ex} roomIndex={roomIndex} k={k} color={color} />}
    </>
  );
}

// Plays the exhibit's event in front of it: once when revived, then each time you walk up to it.
function LiveScene({ ex, roomIndex, k, color }) {
  const SceneComp = sceneFor(ex.id);
  const [x, , z] = scenePosition(roomIndex, k);
  const [playing, setPlaying] = useState(true);
  const time = useRef({ t: 0 });
  const armed = useRef(false);
  const grp = useRef();
  const stageMat = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, toneMapped: false }), [color]);

  useFrame((_, dt) => {
    const d = Math.hypot(playerPos.x - x, playerPos.z - z);
    if (playing) {
      time.current.t += dt;
      const t = time.current.t;
      const s = seg(t, 0, 0.6) * (1 - seg(t, SCENE_LENGTH - 0.8, SCENE_LENGTH));
      if (grp.current) grp.current.scale.setScalar(Math.max(0.0001, s));
      stageMat.opacity = 0.1 + s * 0.3;
      if (t >= SCENE_LENGTH) { setPlaying(false); armed.current = d > 7; }
    } else {
      stageMat.opacity = 0.08;
      if (d > 8) armed.current = true;
      if (armed.current && d < 6) { time.current.t = 0; armed.current = false; setPlaying(true); }
    }
  });

  if (!SceneComp) return null;
  return (
    <group position={[x, 0, z]} rotation-y={x < 0 ? Math.PI / 2 : -Math.PI / 2}>
      <mesh position={[0, 0.02, 0]} rotation-x={-Math.PI / 2} material={stageMat}><ringGeometry args={[2.6, 2.8, 48]} /></mesh>
      {playing && <group ref={grp}><SceneComp time={time.current} tint={color} /></group>}
    </group>
  );
}

function MemoryCore({ roomIndex, color, restored }) {
  const core = useRef();
  const focused = useStore((s) => s.nearTarget?.id === `core-${roomIndex}`);
  const alert = useStore((s) => s.alert);
  const reduced = useStore((s) => s.settings.reducedMotion);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1, toneMapped: false, flatShading: true }), [color]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!core.current) return;
    if (!reduced) core.current.rotation.set(t * 0.4, t * 0.6, 0);
    const flicker = restored ? 2.5 : 0.4 + (reduced ? 0.4 : Math.max(0, Math.sin(t * 9) * Math.sin(t * 2.3)) * 1.6);
    mat.emissiveIntensity = flicker * (focused ? 1.6 : 1);
    mat.emissive.set(alert > 0.5 && !restored ? "#ef4444" : color);
  });

  return (
    <group position={[0, 0, roomCenterZ(roomIndex)]}>
      <mesh position={[0, 0.35, 0]} material={pedestalMat}><cylinderGeometry args={[0.9, 1.1, 0.7, 8]} /></mesh>
      <mesh ref={core} position={[0, 1.6, 0]} material={mat} scale={restored ? 0.55 : 0.45}>
        <icosahedronGeometry args={[1, 0]} />
      </mesh>
      {!restored && (
        <Text font={FONT_BODY} fontSize={0.14} color="#94a3b8" position={[0, 0.85, 1.12]} anchorX="center">
          NOYAU DE MÉMOIRE  |  INSTABLE
        </Text>
      )}
    </group>
  );
}

function HallMonument({ color }) {
  const ending = useStore((s) => s.game.ending);
  const ring = useRef();
  useFrame(({ clock }) => { if (ring.current) ring.current.rotation.z = clock.elapsedTime * 0.2; });
  const z = roomCenterZ(ROOM_COUNT - 1);
  return (
    <group position={[0, 0, z]}>
      <mesh ref={ring} position={[0, 2.6, 0]}>
        <torusGeometry args={[1.4, 0.06, 12, 96]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2} toneMapped={false} />
      </mesh>
      <Text font={FONT_TITLE} fontSize={0.42} color={color} position={[0, 2.6, 0]} anchorX="center">2046</Text>
      {ending && (
        <Text font={FONT_BODY} fontSize={0.24} color="#f1f5f9" position={[0, 1.7, 0]} anchorX="center">
          {ENDINGS[ending].title.toUpperCase()}
        </Text>
      )}
      <MessageWall color={color} />
    </group>
  );
}

// 3D text only has latin glyphs (Orbitron/Inter subsets): anything else becomes a space
const toGlyphs = (t) => String(t).replace(/[^\u0020-\u017f\u2019\u2026]/g, " ").replace(/\s+/g, " ").trim();

// The 2046 message wall: the last 12 messages from every team (full list in the accessible visit)
function MessageWall({ color }) {
  const wall = useStore((s) => s.wall);
  const shown = wall.slice(0, 12);
  return (
    <group position={[W / 2 - T / 2 - 0.05, 2.9, 0]} rotation-y={-Math.PI / 2}>
      <mesh><planeGeometry args={[16, 4.6]} /><meshStandardMaterial color="#111827" emissive={color} emissiveIntensity={0.05} /></mesh>
      <Text font={FONT_TITLE} fontSize={0.3} color={color} position={[0, 1.95, 0.01]} anchorX="center">MUR DES MESSAGES AU FUTUR</Text>
      {shown.length === 0 && (
        <Text font={FONT_BODY} fontSize={0.2} color="#94a3b8" position={[0, 0.6, 0.01]} anchorX="center" maxWidth={12} textAlign="center">
          Aucun message pour l'instant. Laissez le premier depuis le panneau Votre 2046.
        </Text>
      )}
      {shown.map((m, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        return (
          <group key={m.id} position={[-5.2 + col * 5.2, 1.45 - row * 1.0, 0.01]}>
            <Text font={FONT_BODY} fontSize={0.19} color="#f1f5f9" anchorX="center" anchorY="top" maxWidth={4.8} textAlign="center" lineHeight={1.2}>
              {`« ${toGlyphs(m.text)} »`}
            </Text>
            <Text font={FONT_BODY} fontSize={0.14} color={color} anchorX="center" position={[0, -0.72, 0]}>
              {toGlyphs(m.name) || "Anonyme"}
            </Text>
          </group>
        );
      })}
    </group>
  );
}

function Door({ index, color }) {
  const left = useRef(), right = useRef();
  const open = useStore((s) => s.game.doors[index]);
  const z = -(index + 1) * D;
  const half = doorW / 2;
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#1e293b", metalness: 0.7, roughness: 0.3, emissive: "#ef4444", emissiveIntensity: 0.12 }), []);
  useFrame((_, dt) => {
    const target = open ? half + 0.05 : half / 2;
    for (const [ref, s] of [[left, -1], [right, 1]]) {
      if (!ref.current) continue;
      ref.current.position.x += (s * target - ref.current.position.x) * Math.min(1, dt * 3);
    }
    mat.emissive.set(open ? color : "#ef4444");
  });
  return (
    <group position={[0, doorH / 2, z]}>
      <mesh ref={left} position={[-half / 2, 0, 0]} material={mat}><boxGeometry args={[half, doorH, 0.15]} /></mesh>
      <mesh ref={right} position={[half / 2, 0, 0]} material={mat}><boxGeometry args={[half, doorH, 0.15]} /></mesh>
    </group>
  );
}

// Architectural details stay flush to walls or overhead so every puzzle route stays clear.
function Architecture({ z, color, damaged }) {
  return <group position={[0, 0, z]}>
    {[-10, -5, 0, 5, 10].map((offset) => <group key={offset} position={[0, 0, offset]}>
      <mesh position={[0, 6.65, 0]} castShadow><boxGeometry args={[23.6, 0.3, 0.22]} /><meshStandardMaterial color="#56616b" roughness={0.65} metalness={0.55} /></mesh>
      {[-1, 1].map((side) => <group key={side}>
        <mesh position={[side * 11.65, 3.3, 0]}><boxGeometry args={[0.22, 6.6, 0.35]} /><meshStandardMaterial color="#525a61" roughness={0.8} /></mesh>
        <mesh position={[side * 5, 6.42, 0]} rotation-x={Math.PI / 2}><boxGeometry args={[3.2, 0.6, 0.06]} /><meshStandardMaterial color="#f4e9d2" emissive={damaged ? "#ff8654" : "#fff1d6"} emissiveIntensity={1.2} /></mesh>
      </group>)}
    </group>)}
    {[-1, 1].map((side) => <group key={side}>
      <mesh position={[side * 11.74, 0.55, 0]}><boxGeometry args={[0.1, 1.1, 27.5]} /><meshStandardMaterial color="#393f45" roughness={0.9} /></mesh>
      <mesh position={[side * 8, 6.1, 0]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.14, 0.14, 27, 8]} /><meshStandardMaterial color="#7b8388" metalness={0.7} roughness={0.45} /></mesh>
      {[-12, 12].map((offset) => <group key={offset} position={[side * 11.7, 2.8, offset]} rotation-y={-side * Math.PI / 2}>
        <mesh><boxGeometry args={[1.7, 0.65, 0.06]} /><meshStandardMaterial color="#193d32" /></mesh>
        <Text font={FONT_BODY} fontSize={0.18} position={[0, 0, 0.04]} color="#c5ffdf">SORTIE →</Text>
      </group>)}
    </group>)}
    {Array.from({ length: 13 }, (_, i) => <mesh key={i} position={[0, 0.018, -12 + i * 2]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[0.08, 0.7]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3} />
    </mesh>)}
  </group>;
}
