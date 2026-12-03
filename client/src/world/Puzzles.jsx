// 3D side of the room puzzles (rules live in shared/puzzles/*). Everything here only shows the
// authoritative state and turns beam hits into actions; floor checks run in net.localTick / server.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, Billboard } from "@react-three/drei";
import * as THREE from "three";
import { PUZZLE_SPOTS, spotWorld, roomCenterZ, reachableRoom } from "@shared/game.js";
import { MUSEUM } from "@shared/museum.js";
import { SYMBOLS, SHARD_COUNT } from "@shared/puzzles/index.js";
import { useStore } from "../state/store.js";
import { dispatch, serverTime } from "../net/net.js";
import { registerTarget, playerPos } from "./targets.js";
import { sfx } from "../audio/sfx.js";
import { camFx } from "./cinematic.js";
import { PhysBody, blast } from "./Physics.jsx";
import { FONT_BODY, FONT_TITLE } from "./Museum.jsx";

const glow = (color, intensity = 1.6) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, toneMapped: false });
const darkMat = new THREE.MeshStandardMaterial({ color: "#0f172a", metalness: 0.6, roughness: 0.35 });

const usePuzzle = (i) => useStore((s) => s.game.rooms[i].puzzle);

export default function Puzzles() {
  return (
    <group>
      <TimelineBoard />
      <Decoder />
      <Plates />
      <Rescue />
    </group>
  );
}

// ── Room 0: timeline ──────────────────────────────────────────
// A frieze behind the core fills up, oldest first. Card holders are shown on the exhibits.
function TimelineBoard() {
  const pz = usePuzzle(0);
  const color = MUSEUM.rooms[0].color;
  const sorted = useMemo(() => [...MUSEUM.rooms[0].exhibits].sort((a, b) => a.year - b.year), []);
  const placed = pz?.data?.placed || [];
  const solved = pz?.status === "solved";
  const z = roomCenterZ(0);
  const onMat = useMemo(() => glow(color, 1.4), [color]);
  return (
    <group position={[0, 3.3, z - 3.2]}>
      <mesh material={darkMat}><boxGeometry args={[7.2, 1.5, 0.08]} /></mesh>
      <Text font={FONT_TITLE} fontSize={0.2} color={color} position={[0, 0.5, 0.06]} anchorX="center">
        {solved ? "FRISE RESTAUREE" : "FRISE CHRONOLOGIQUE"}
      </Text>
      {sorted.map((ex, k) => {
        const on = placed.includes(ex.id);
        const x = (k - 2) * 1.35;
        return (
          <group key={ex.id} position={[x, -0.15, 0.06]}>
            <mesh material={on ? onMat : darkMat}><boxGeometry args={[1.15, 0.6, 0.04]} /></mesh>
            <Text font={FONT_TITLE} fontSize={0.2} color={on ? "#0b1020" : "#475569"} position={[0, 0, 0.04]} anchorX="center" anchorY="middle">
              {on ? String(ex.year) : "?"}
            </Text>
          </group>
        );
      })}
      {!solved && (
        <Text font={FONT_BODY} fontSize={0.13} color="#94a3b8" position={[0, -0.62, 0.06]} anchorX="center">
          Ravivez les souvenirs du plus ancien au plus récent
        </Text>
      )}
    </group>
  );
}

// ── Room 1: decoder ───────────────────────────────────────────
function SymbolShape({ index, mat, size = 0.22 }) {
  switch (SYMBOLS[index]?.id) {
    case "cercle": return <mesh material={mat}><torusGeometry args={[size * 0.8, size * 0.18, 8, 32]} /></mesh>;
    case "triangle": return <mesh material={mat} rotation-x={Math.PI / 2}><cylinderGeometry args={[size, size, 0.05, 3]} /></mesh>;
    case "carre": return <mesh material={mat}><boxGeometry args={[size * 1.4, size * 1.4, 0.05]} /></mesh>;
    case "losange": return <mesh material={mat} rotation-z={Math.PI / 4}><boxGeometry args={[size * 1.2, size * 1.2, 0.05]} /></mesh>;
    case "croix": return (
      <group>
        <mesh material={mat} rotation-z={Math.PI / 4}><boxGeometry args={[size * 1.8, size * 0.4, 0.05]} /></mesh>
        <mesh material={mat} rotation-z={-Math.PI / 4}><boxGeometry args={[size * 1.8, size * 0.4, 0.05]} /></mesh>
      </group>
    );
    case "hexagone": return <mesh material={mat} rotation-x={Math.PI / 2}><cylinderGeometry args={[size, size, 0.05, 6]} /></mesh>;
    default: return null;
  }
}

function Decoder() {
  const pz = usePuzzle(1);
  const players = useStore((s) => s.players);
  const mode = useStore((s) => s.mode);
  const color = MUSEUM.rooms[1].color;
  const symMat = useMemo(() => glow(color, 2), [color]);
  const dimMat = useMemo(() => glow("#334155", 0.6), []);
  const keyMats = useMemo(() => SYMBOLS.map(() => glow(color, 0.8)), [color]);
  const flash = useRef(SYMBOLS.map(() => 0));
  if (!pz) return null;
  const [tx, tz] = spotWorld(1, PUZZLE_SPOTS.terminal);
  const [kx, kz] = spotWorld(1, PUZZLE_SPOTS.keypad);
  const d = pz.data;
  const solved = pz.status === "solved";
  const listener = d && players[d.viewer]?.name;
  const coop = mode === "online" && Object.keys(players).length > 1;

  return (
    <group>
      {/* LIGO terminal, facing the entrance */}
      <group position={[tx, 0, tz]}>
        <mesh position={[0, 0.6, 0]} material={darkMat}><boxGeometry args={[2.6, 1.2, 0.6]} /></mesh>
        <group position={[0, 2.05, 0]}>
          <mesh material={darkMat}><boxGeometry args={[2.8, 1.5, 0.1]} /></mesh>
          <Text font={FONT_TITLE} fontSize={0.14} color={color} position={[0, 0.55, 0.07]} anchorX="center">
            TERMINAL LIGO
          </Text>
          {solved ? (
            <Text font={FONT_BODY} fontSize={0.18} color={color} position={[0, -0.05, 0.07]} anchorX="center">Signal décodé</Text>
          ) : d?.seq ? (
            d.seq.map((s, i) => (
              <group key={i} position={[(i - 1.5) * 0.6, -0.05, 0.08]}>
                <SymbolShape index={s} mat={i < d.input.length ? dimMat : symMat} />
              </group>
            ))
          ) : (
            <Text font={FONT_BODY} fontSize={0.13} color="#cbd5e1" position={[0, -0.05, 0.07]} anchorX="center" maxWidth={2.5} textAlign="center">
              {d ? `Signal chiffré. Seul ${listener || "un coéquipier"} peut l'entendre : écoutez-le.` : "Signal en attente"}
            </Text>
          )}
          {!solved && d?.seq && coop && (
            <Text font={FONT_BODY} fontSize={0.11} color="#94a3b8" position={[0, -0.6, 0.07]} anchorX="center">
              Vous seul voyez ce signal : dictez-le à vos coéquipiers
            </Text>
          )}
        </group>
      </group>

      {/* Keypad at the other end, facing the far wall (shoot the keys or press E) */}
      <group position={[kx, 0, kz]} rotation-y={Math.PI}>
        <mesh position={[0, 0.6, 0]} material={darkMat}><boxGeometry args={[2.6, 1.2, 0.6]} /></mesh>
        <group position={[0, 2.05, 0]}>
          <mesh material={darkMat}><boxGeometry args={[2.8, 1.6, 0.1]} /></mesh>
          <Text font={FONT_TITLE} fontSize={0.13} color={color} position={[0, 0.65, 0.07]} anchorX="center">
            {solved ? "DECODEUR OUVERT" : `CANAL ${d?.round ?? 1}/3  |  ${d?.input.length ?? 0} / 4`}
          </Text>
          {SYMBOLS.map((sym, i) => (
            <Key key={sym.id} i={i} pos={[((i % 3) - 1) * 0.8, 0.12 - Math.floor(i / 3) * 0.6, 0.07]}
              world={[kx - ((i % 3) - 1) * 0.8, 2.17 - Math.floor(i / 3) * 0.6, kz - 0.1]}
              mat={keyMats[i]} flash={flash} solved={solved} />
          ))}
        </group>
      </group>
    </group>
  );
}

function Key({ i, pos, world, mat, flash, solved }) {
  const myId = useStore((s) => s.myId);
  useEffect(() => registerTarget(`key:${i}`, {
    pos: new THREE.Vector3(...world), radius: 0.3, label: `Touche : ${SYMBOLS[i].name}`,
    enabled: () => {
      const { game, mode, players } = useStore.getState();
      const pz = game.rooms[1].puzzle;
      if (pz?.status !== "active" || reachableRoom(game) < 1) return false;
      return !(mode === "online" && Object.keys(players).length > 1 && pz.data?.viewer === myId);
    },
    hit: () => { flash.current[i] = 1; dispatch({ type: "puzzle:action", roomIndex: 1, action: "press", payload: { symbol: i } }); }
  }), [i, myId]);
  useFrame((_, dt) => {
    flash.current[i] = Math.max(0, flash.current[i] - dt * 3);
    mat.emissiveIntensity = solved ? 0.3 : 0.8 + flash.current[i] * 3;
  });
  return (
    <group position={pos}>
      <mesh material={darkMat} position={[0, 0, -0.02]}><boxGeometry args={[0.6, 0.48, 0.04]} /></mesh>
      <SymbolShape index={i} mat={mat} size={0.15} />
      <Text font={FONT_BODY} fontSize={0.07} color="#cbd5e1" position={[0, -0.19, 0.03]} anchorX="center">{SYMBOLS[i].name}</Text>
    </group>
  );
}

// ── Room 2: sync plates ───────────────────────────────────────
function Plates() {
  const pz = usePuzzle(2);
  const color = MUSEUM.rooms[2].color;
  if (!pz?.data || pz.status === "locked") return null;
  return pz.data.activeUntil.map((_, i) => <Plate key={`${i}/${pz.data.n}`} i={i} color={color} />);
}

function Plate({ i, color }) {
  const [x, z] = spotWorld(2, PUZZLE_SPOTS.plates[i]);
  const ring = useRef(), label = useRef();
  const mat = useMemo(() => glow(color, 0.4), [color]);
  const offMat = useMemo(() => glow("#64748b", 0.3), []);
  useFrame(() => {
    const pz = useStore.getState().game.rooms[2].puzzle;
    if (!pz?.data) return;
    const solved = pz.status === "solved";
    const left = Math.max(0, (pz.data.activeUntil[i] ?? 0) - serverTime());
    const frac = solved ? 1 : left / pz.data.windowMs;
    mat.emissiveIntensity = solved ? 2 : 0.3 + frac * 2.5;
    if (ring.current) ring.current.scale.setScalar(0.3 + frac * 0.7);
    const text = solved ? "OK" : left > 0 ? `${Math.ceil(left / 1000)} s` : String(i + 1);
    if (label.current && label.current.text !== text) { label.current.text = text; label.current.sync(); }
  });
  return (
    <group position={[x, 0.03, z]}>
      <mesh rotation-x={-Math.PI / 2} material={offMat}><ringGeometry args={[1.15, 1.3, 48]} /></mesh>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.01, 0]} material={mat}><circleGeometry args={[1.1, 48]} /></mesh>
      <Text ref={label} font={FONT_TITLE} fontSize={0.4} color="#f8fafc" position={[0, 0.05, 0]} rotation-x={-Math.PI / 2} anchorX="center" anchorY="middle">
        {String(i + 1)}
      </Text>
      <Billboard position={[0, 1.6, 0]}>
        <Text font={FONT_BODY} fontSize={0.16} color={color} anchorX="center">{`PLAQUE ${i + 1}`}</Text>
      </Billboard>
    </group>
  );
}

// ── Room 3: rescue (drones guard shards) ──────────────────────
function Rescue() {
  const pz = usePuzzle(3);
  if (!pz?.data || pz.status === "locked") return null;
  return Array.from({ length: SHARD_COUNT }, (_, i) => <Shard key={i} i={i} />);
}

function Shard({ i }) {
  const [x, z] = spotWorld(3, PUZZLE_SPOTS.shards[i]);
  const color = MUSEUM.rooms[3].color;
  const drone = useStore((s) => s.game.rooms[3].puzzle?.data?.drones[i]);
  const got = useStore((s) => s.game.rooms[3].puzzle?.data?.collected[i]);
  const reduced = useStore((s) => s.settings.reducedMotion);
  const crystal = useRef(), droneRef = useRef();
  const mat = useMemo(() => glow(color, 1.8), [color]);
  const eyeMat = useMemo(() => glow("#ef4444", 3), []);
  const coneMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ef4444", transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }), []);
  const droneY = 2.6;
  const bolt = useRef(), shot = useRef({ live: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, cool: 2 + i * 0.6, life: 0 });
  const [wreck, setWreck] = useState(null);
  const had = useRef(!!drone);
  // the drone dies: explosion, debris flying, nearby props thrown
  useEffect(() => {
    if (had.current && !drone) {
      const p = target.pos;
      sfx("explode", { x: p.x, z: p.z });
      blast(p.x, p.y, p.z, 6, 9);
      camFx.shake = Math.max(camFx.shake, 0.5);
      setWreck([p.x, p.y, p.z]);
    }
    had.current = !!drone;
  }, [drone, target]);
  const target = useMemo(() => ({ pos: new THREE.Vector3(x, droneY, z) }), [x, z]);

  useEffect(() => registerTarget(`drone:${i}`, {
    pos: target.pos, radius: 0.45, label: "Abattre le drone d'ORACLE",
    enabled: () => {
      const pz = useStore.getState().game.rooms[3].puzzle;
      return pz?.status === "active" && !!pz.data?.drones[i];
    },
    hit: () => dispatch({ type: "puzzle:action", roomIndex: 3, action: "droneHit", payload: { drone: i } })
  }), [i, target]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (crystal.current && !reduced) crystal.current.rotation.y = t * 1.2 + i;
    if (droneRef.current) {
      const bob = reduced ? 0 : Math.sin(t * 2 + i) * 0.15;
      const sway = reduced ? 0 : Math.sin(t * 0.7 + i * 2) * 0.5;
      // patrol a figure-eight over its shard
      const px = reduced ? 0 : Math.sin(t * 0.5 + i) * 2.2, pz = reduced ? 0 : Math.sin(t + i) * 1.2;
      droneRef.current.position.set(x + sway + px, droneY + bob, z + pz);
      target.pos.copy(droneRef.current.position);
      // face the player and fire slow, dodgeable bolts when in range
      const dx = playerPos.x - target.pos.x, dz = playerPos.z - target.pos.z, d = Math.hypot(dx, dz);
      droneRef.current.rotation.y = Math.atan2(dx, dz);
      const sh = shot.current, active = useStore.getState().game.rooms[3].puzzle?.status === "active";
      const style = useStore.getState().settings.playStyle;
      if (!sh.live && active && style !== "calm" && d < 13 && !useStore.getState().cinematic && (sh.cool -= dt) <= 0) {
        const ty = playerPos.y + 1.2, dy = ty - target.pos.y, len = Math.hypot(dx, dy, dz) || 1, v = reduced ? 6 : 9;
        Object.assign(sh, { live: true, x: target.pos.x, y: target.pos.y, z: target.pos.z, vx: dx / len * v, vy: dy / len * v, vz: dz / len * v, life: 0, cool: (style === "challenge" ? 1.4 : 2.6) + Math.random() * 1.4 });
        sfx("droneShot", { x: sh.x, z: sh.z });
      }
    }
    const sh = shot.current;
    if (sh.live) {
      sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.z += sh.vz * dt; sh.life += dt;
      const hx = sh.x - playerPos.x, hz = sh.z - playerPos.z, hy = sh.y - (playerPos.y + 1.1);
      if (hx * hx + hz * hz < 0.36 && Math.abs(hy) < 0.9) {
        sh.live = false;
        const n = Math.hypot(sh.vx, sh.vz) || 1;
        camFx.kx = (sh.vx / n) * 7; camFx.kz = (sh.vz / n) * 7; camFx.shake = Math.max(camFx.shake, 0.7);
        sfx("hurt");
        useStore.setState({ alert: Math.max(useStore.getState().alert, 0.6) });
        setTimeout(() => useStore.getState().alert === 0.6 && useStore.setState({ alert: 0 }), 260);
      } else if (sh.life > 3 || sh.y < 0) { sh.live = false; sfx("impact", { x: sh.x, z: sh.z, vol: 0.3 }); }
    }
    if (bolt.current) { bolt.current.visible = sh.live; bolt.current.position.set(sh.x, sh.y, sh.z); }
  });

  const debris = wreck && [0, 1, 2, 3].map((k) => (
    <PhysBody key={`w${k}`} type={k === 0 ? "orb" : "debris"} color="#ef4444"
      pos={[wreck[0] + (k - 1.5) * 0.2, wreck[1], wreck[2]]} vel={[(Math.random() - 0.5) * 6, 3 + Math.random() * 3, (Math.random() - 0.5) * 6]} />
  ));
  const boltMesh = <mesh ref={bolt} visible={false} material={eyeMat}><sphereGeometry args={[0.13, 10, 8]} /></mesh>;
  if (got) return <group>{debris}{boltMesh}</group>;
  return (
    <group>
      {debris}{boltMesh}
      <group position={[x, 0, z]}>
        <mesh ref={crystal} position={[0, 0.9, 0]} material={mat} scale={[0.3, 0.5, 0.3]}><octahedronGeometry args={[1, 0]} /></mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} material={drone ? eyeMat : mat}><ringGeometry args={[0.9, 1.05, 32]} /></mesh>
      </group>
      {drone && (
        <group ref={droneRef} position={[x, droneY, z]}>
          <mesh material={darkMat}><sphereGeometry args={[0.32, 16, 12]} /></mesh>
          <mesh material={eyeMat} position={[0, 0, 0.26]}><sphereGeometry args={[0.1, 12, 8]} /></mesh>
          <mesh material={darkMat} rotation-z={Math.PI / 2}><torusGeometry args={[0.45, 0.04, 6, 24]} /></mesh>
          {/* scan cone toward the shard */}
          <mesh position={[0, -1.1, 0]} material={coneMat}><cylinderGeometry args={[0.02, 0.5, 1.8, 16, 1, true]} /></mesh>
        </group>
      )}
    </group>
  );
}
