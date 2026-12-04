// Cars in the era streets: one parked car per street you can drive (E to get in, E to get out),
// traffic that loops along the road and stops for people, and roadside history signs: drive (or
// walk) past one and the car radio tells what happened that year. Client-only and cosmetic for
// multiplayer (other players just see you where the car is).
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Text } from "@react-three/drei";
import * as THREE from "three";
import { useStore } from "../state/store.js";
import { sfx, audioOut } from "../audio/sfx.js";
import { award } from "../game/progress.js";
import { input } from "../state/input.js";
import { resolve } from "./colliders.js";
import { camFx } from "./cinematic.js";
import { playerPos } from "./targets.js";
import { puff } from "./Particles.jsx";
import { ROAD_EVENTS } from "../game/roadEvents.js";
import { EXPEDITIONS } from "@shared/expeditions.js";

const FONT = "/fonts/inter-400.woff", TITLE = "/fonts/orbitron-700.woff";
const HALF_W = 0.9, HALF_L = 2.1;

// ── the car you drive ────────────────────────────────
// yaw follows the player convention: forward = (-sin yaw, -cos yaw)
export const drive = { active: false, car: null, x: 0, z: 0, yaw: 0, speed: 0, steer: 0, rev: 0, list: [] };
const cars = new Map(); // id -> { id, x, z, yaw, color, ev, era }
export const trafficBoxes = [];

function carBox(x, z, yaw, h = 1.5) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const hx = c * HALF_W + s * HALF_L, hz = s * HALF_W + c * HALF_L;
  return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, h };
}

// parked drivable cars block walking like any other car
export function drivableColliders() {
  const out = [];
  for (const c of cars.values()) if (drive.car !== c) out.push(carBox(c.x, c.z, c.yaw));
  return out;
}

const blockedAt = (x, z) => drive.list.some((b) => b.h > 0.45 && x > b.minX - 0.4 && x < b.maxX + 0.4 && z > b.minZ - 0.4 && z < b.maxZ + 0.4);

function enterCar(c) {
  document.exitPointerLock?.();
  Object.assign(drive, { active: true, car: c, x: c.x, z: c.z, yaw: c.yaw, speed: 0, steer: 0 });
  drive.rev++;
  sfx("door"); sfx("thud", { vol: 0.4 });
  useStore.setState({ driving: true });
  const s = useStore.getState();
  if (!s.driveTold) {
    useStore.setState({ driveTold: true });
    s.say(["Au volant ! Z ou flèche haut pour accélérer, S pour freiner puis reculer, Q et D pour tourner, Espace pour le frein à main. E pour descendre.",
      "Roulez le long de la rue : à chaque panneau, la radio raconte un événement de l'époque."], "Radio de bord", null, { mood: "warm", source: "script" });
  }
}

function exitCar() {
  const c = drive.car;
  if (!c) return;
  c.x = drive.x; c.z = drive.z; c.yaw = drive.yaw;
  const sin = Math.sin(drive.yaw), cos = Math.cos(drive.yaw);
  // try the driver's side (left), then the right, then behind, then in front
  const spots = [[-cos * 2, sin * 2], [cos * 2, -sin * 2], [sin * 3.4, cos * 3.4], [-sin * 3.4, -cos * 3.4]].map(([dx, dz]) => [drive.x + dx, drive.z + dz]);
  const at = spots.find(([x, z]) => !blockedAt(x, z)) || spots[0];
  Object.assign(drive, { active: false, car: null, speed: 0, steer: 0 });
  drive.rev++;
  stopEngine();
  sfx("door");
  useStore.setState({ driving: false });
  input.respawnAt = at; input.respawnYaw = c.yaw; input.respawn = true;
}

// leave the car where it is without moving the hero (respawn after a knockout, level change)
export function parkCar() {
  const c = drive.car;
  if (!c) return;
  c.x = drive.x; c.z = drive.z; c.yaw = drive.yaw;
  Object.assign(drive, { active: false, car: null, speed: 0, steer: 0 });
  drive.rev++; stopEngine();
  useStore.setState({ driving: false });
}

// E near a parked car, or (while driving) E to get out
export function driveTarget(p) {
  if (drive.active) return { type: "drive", id: "drive-exit", label: "Descendre de la voiture", act: exitCar };
  let best = null, bd = 3.2;
  for (const c of cars.values()) {
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d < bd) { bd = d; best = { type: "drive", id: `drive-${c.id}`, label: "Conduire la voiture", act: () => enterCar(c) }; }
  }
  return best;
}

const ACC = 8, BRAKE = 18, MAX = 15, MAX_BOOST = 20, REV = -5, WHEELBASE = 2.6, STEER_MAX = 0.55;
const probe = { x: 0, z: 0 };
// one physics step of the car. ctl: { throttle -1..1, steer -1..1 (left +), handbrake, boost }
export function stepDrive(dt, ctl, blocking) {
  const d = drive;
  d.list = blocking;
  const top = ctl.boost ? MAX_BOOST : MAX;
  if (ctl.throttle > 0.05) d.speed += (d.speed < 0 ? BRAKE : ACC * (1 - Math.max(0, d.speed) / (top + 2))) * ctl.throttle * dt;
  else if (ctl.throttle < -0.05) d.speed -= (d.speed > 0 ? BRAKE : ACC * 0.6) * -ctl.throttle * dt;
  else d.speed -= Math.sign(d.speed) * Math.min(Math.abs(d.speed), (1.5 + Math.abs(d.speed) * 0.25) * dt); // rolling drag
  if (ctl.handbrake) d.speed -= Math.sign(d.speed) * Math.min(Math.abs(d.speed), 14 * dt);
  d.speed = THREE.MathUtils.clamp(d.speed, REV, top);
  d.steer += (ctl.steer - d.steer) * Math.min(1, dt * 6);
  // bicycle model: tighter turns when slow, gentler at speed; the handbrake swings the tail
  const angle = d.steer * STEER_MAX * (1 - Math.min(0.55, Math.abs(d.speed) / 36)) * (ctl.handbrake ? 1.5 : 1);
  d.yaw += (d.speed / WHEELBASE) * Math.tan(angle) * dt;
  const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw);
  const before = Math.abs(d.speed);
  d.x += fx * d.speed * dt; d.z += fz * d.speed * dt;
  // collision: the car is three circles along its length; each pushes the whole car
  let push = 0;
  for (const k of [1.25, 0, -1.25]) {
    probe.x = d.x + fx * k; probe.z = d.z + fz * k;
    const ox = probe.x, oz = probe.z;
    resolve(probe, 0.95, blocking);
    const px = probe.x - ox, pz = probe.z - oz;
    if (px || pz) { d.x += px; d.z += pz; push += Math.hypot(px, pz); }
  }
  if (push > 0.015 && before > 2.5) { // crash: bounce back, shake, a thud and some dust
    sfx("thud", { force: Math.min(1, before / 12), vol: 0.9 }); sfx("impact", { vol: Math.min(1, before / 14) });
    camFx.shake = Math.max(camFx.shake, Math.min(0.5, before / 30));
    puff(d.x + fx * 2, 0, d.z + fz * 2, 6, { spread: 1.4 });
    d.speed *= -0.25;
  } else if (push > 0.015) d.speed *= 0.6;
  if (Math.abs(d.speed) > 9 && Math.abs(d.steer) > 0.6 && Math.random() < dt * 20) puff(d.x - fx * 2, 0, d.z - fz * 2, 1, { spread: 0.6, size: 0.4, life: 0.7 });
  updateEngine();
}

// a gentle generated engine note (two detuned saws through a low-pass), pitch follows speed
let engine = null;
function updateEngine() {
  if (!engine) {
    const a = audioOut();
    if (!a || a.ctx.state !== "running") return;
    const { ctx, out } = a;
    const g = ctx.createGain(); g.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 380; lp.Q.value = 2;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = o2.type = "sawtooth"; o1.frequency.value = 42; o2.frequency.value = 42.7;
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(out);
    o1.start(); o2.start();
    engine = { ctx, g, lp, o1, o2 };
  }
  const v = Math.abs(drive.speed), t = engine.ctx.currentTime, ev = drive.car?.ev;
  const f = (ev ? 90 : 38) + v * (ev ? 18 : 5.5);
  engine.o1.frequency.setTargetAtTime(f, t, 0.08); engine.o2.frequency.setTargetAtTime(f * 1.012, t, 0.08);
  engine.lp.frequency.setTargetAtTime(ev ? 900 : 300 + v * 40, t, 0.1);
  engine.g.gain.setTargetAtTime(ev ? 0.012 + v * 0.0015 : 0.035 + v * 0.004, t, 0.1);
}
function stopEngine() {
  if (!engine) return;
  const e = engine; engine = null;
  e.g.gain.setTargetAtTime(0, e.ctx.currentTime, 0.1);
  setTimeout(() => { try { e.o1.stop(); e.o2.stop(); e.g.disconnect(); } catch { /* already stopped */ } }, 600);
}

// ── looks ────────────────────────────────────────────
export function CarBody({ color, ev = false, wreck = false, glow = 0.6, brake = null }) {
  const body = useMemo(() => new THREE.MeshStandardMaterial({ color, metalness: wreck ? 0.1 : 0.75, roughness: wreck ? 0.95 : 0.28 }), [color, wreck]);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: wreck ? "#3f3f46" : "#0b1220", metalness: 0.9, roughness: 0.05 }), [wreck]);
  return <group>
    <mesh position={[0, 0.55, 0]} material={body} castShadow><boxGeometry args={[1.8, 0.62, 4.2]} /></mesh>
    <mesh position={[0, 1.05, ev ? 0 : -0.25]} material={body} castShadow><boxGeometry args={[1.62, 0.5, ev ? 2.8 : 2.2]} /></mesh>
    <mesh position={[0, 1.06, ev ? 0 : -0.25]} material={glass}><boxGeometry args={[1.64, 0.4, ev ? 2.7 : 2.1]} /></mesh>
    {[-1.35, 1.35].flatMap((wz) => [-0.88, 0.88].map((wx) => <mesh key={`${wx}${wz}`} position={[wx, 0.34, wz]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.34, 0.34, 0.24, 16]} /><meshStandardMaterial color="#111" roughness={0.9} /></mesh>))}
    {!wreck && [-0.6, 0.6].map((hx) => <mesh key={hx} position={[hx, 0.62, 2.11]}><boxGeometry args={[0.36, 0.14, 0.02]} /><meshStandardMaterial color="#fff" emissive={ev ? "#bae6fd" : "#fef3c7"} emissiveIntensity={glow * 2} /></mesh>)}
    {!wreck && [-0.6, 0.6].map((hx) => <mesh key={`t${hx}`} position={[hx, 0.66, -2.11]}><boxGeometry args={[0.4, 0.12, 0.02]} /><meshStandardMaterial ref={(m) => { if (m && brake) brake.current.add(m); }} color="#b91c1c" emissive="#ef4444" emissiveIntensity={glow} /></mesh>)}
    {wreck && <mesh position={[0, 1.32, -0.25]}><boxGeometry args={[1.5, 0.04, 2]} /><meshStandardMaterial color="#a8a29e" roughness={1} /></mesh>}
  </group>;
}

// The parked car you can take. at: world [x, z]; yaw in the player convention.
export function Drivable({ id, at, yaw = 0, color, ev = false, night = false }) {
  const g = useRef(), brake = useRef(new Set()), ring = useRef();
  const car = useMemo(() => ({ id, x: at[0], z: at[1], yaw, color, ev }), [id, at[0], at[1], yaw, color, ev]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    cars.set(id, car); drive.rev++;
    return () => {
      cars.delete(id); drive.rev++;
      if (drive.car === car) { Object.assign(drive, { active: false, car: null, speed: 0 }); stopEngine(); useStore.setState({ driving: false }); }
    };
  }, [id, car]);
  useFrame(({ clock }) => {
    if (!g.current) return;
    const mine = drive.car === car;
    const x = mine ? drive.x : car.x, z = mine ? drive.z : car.z, y = mine ? drive.yaw : car.yaw;
    g.current.position.set(x, 0, z);
    g.current.rotation.set(0, y + Math.PI, mine ? -drive.steer * Math.min(1, Math.abs(drive.speed) / 15) * 0.04 : 0);
    const braking = mine && (input.keys.has("KeyS") || input.keys.has("ArrowDown") || input.keys.has("Space"));
    for (const m of brake.current) m.emissiveIntensity = braking ? 3 : night ? 1.2 : 0.4;
    if (ring.current) { ring.current.visible = !drive.active; ring.current.material.opacity = 0.35 + Math.sin(clock.elapsedTime * 3) * 0.2; }
  });
  const near = useStore((s) => s.nearTarget?.id === `drive-${id}`);
  const driving = useStore((s) => s.driving);
  return <group ref={g}>
    <CarBody color={color} ev={ev} glow={night ? 1 : 0.4} brake={brake} />
    <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} scale={[1, 1.9, 1]}><ringGeometry args={[1.45, 1.6, 40]} /><meshBasicMaterial color="#fde68a" transparent opacity={0.5} toneMapped={false} /></mesh>
    {!driving && <Billboard position={[0, 2.3, 0]}><Text font={FONT} fontSize={0.2} color="#fde68a" outlineWidth={0.014} outlineColor="#0f172a">{near ? "E  |  CONDUIRE" : "VOITURE LIBRE"}</Text></Billboard>}
  </group>;
}

// ── traffic: cars loop along the street (an oval: right lane down, U-turn, back up) ──
const R = 2.5, Z1 = 34, Z0 = -17, L1 = Z1 - Z0, LOOP = 2 * L1 + 2 * Math.PI * R;
function loopAt(s) {
  s = ((s % LOOP) + LOOP) % LOOP;
  if (s < L1) return [R, Z1 - s, 0];
  s -= L1;
  if (s < Math.PI * R) { const a = s / R; return [R * Math.cos(a), Z0 - R * Math.sin(a), a]; }
  s -= Math.PI * R;
  if (s < L1) return [-R, Z0 + s, Math.PI];
  const a = (s - L1) / R;
  return [-R * Math.cos(a), Z1 + R * Math.sin(a), Math.PI + a];
}
const TRAFFIC_PAINT = [["#2563eb", "#f8fafc", "#b91c1c"], ["#334155", "#7f1d1d", "#e5e7eb"], ["#f8fafc", "#86efac", "#7dd3fc"], ["#7c5a3a"]];

export function Traffic({ era, origin }) {
  const paints = TRAFFIC_PAINT[era];
  const state = useMemo(() => paints.map((c, i) => ({ s: (i * LOOP) / paints.length, v: 0, honk: 0 })), [paints]);
  const refs = useRef([]), brakes = useRef(paints.map(() => ({ current: new Set() })));
  const reduced = useStore((s) => s.settings.reducedMotion);
  const night = era === 1 || era === 3;
  const cruise = era === 3 ? 4 : era === 2 ? 6 : 7.5;
  useEffect(() => () => { trafficBoxes.length = 0; }, []);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    trafficBoxes.length = 0;
    state.forEach((c, i) => {
      const [lx, lz, yaw] = loopAt(c.s);
      const x = origin[0] + lx, z = origin[1] + lz;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      // stop for a person (or your car) ahead, and keep a gap to the car in front
      const ax = x + fx * 4.2, az = z + fz * 4.2;
      const person = Math.hypot(playerPos.x - ax, playerPos.z - az) < (drive.active ? 3.6 : 2.6);
      const gap = Math.min(...state.map((o) => (o === c ? Infinity : ((o.s - c.s) % LOOP + LOOP) % LOOP)));
      const want = reduced || person || gap < 8 ? 0 : cruise;
      c.v += (want - c.v) * Math.min(1, dt * (want < c.v ? 4 : 1.2));
      c.s += c.v * dt;
      if (person && c.v < 1 && (c.honk -= dt) < 0) { c.honk = 4; sfx("tick", { x, z, vol: 0.5 }); sfx("lever", { x, z, vol: 0.4 }); }
      const g = refs.current[i];
      if (g) { g.position.set(x, 0, z); g.rotation.set(0, yaw + Math.PI, 0); }
      for (const m of brakes.current[i].current) m.emissiveIntensity = want < c.v - 0.5 || c.v < 0.3 ? 3 : night ? 1.2 : 0.4;
      trafficBoxes.push(carBox(x, z, yaw));
    });
  });
  return paints.map((c, i) => <group key={i} ref={(g) => { refs.current[i] = g; }}>
    <CarBody color={c} ev={era === 2} glow={night ? 1 : 0.4} brake={brakes.current[i]} />
  </group>);
}

// ── roadside history signs ───────────────────────────
const heard = new Set();
export function RoadSigns({ era, origin }) {
  const list = ROAD_EVENTS[era] || [];
  const color = EXPEDITIONS[era].color;
  const seen = useStore((s) => s.career.culture || []);
  useEffect(() => { heard.clear(); }, [era]);
  useFrame(() => {
    for (const ev of list) {
      const x = origin[0] + ev.side * 6.4, z = origin[1] + ev.z;
      const d = Math.hypot(playerPos.x - x, playerPos.z - z);
      if (d < (drive.active ? 7 : 2.6) && !heard.has(ev.id)) {
        heard.add(ev.id);
        const s = useStore.getState();
        s.say([ev.text], `Radio · ${EXPEDITIONS[era].year}`, null, { append: true, mood: "warm", source: "script" });
        const key = `road:${era}:${ev.id}`;
        if (!(s.career.culture || []).includes(key)) {
          const career = { ...s.career, culture: [...(s.career.culture || []), key] };
          useStore.setState({ career });
          try { localStorage.setItem("a2046:career:v1", JSON.stringify(career)); } catch { /* private mode */ }
          sfx("revive", { vol: 0.5 }); award(60, "Histoire");
        }
      }
      if (d > 14) heard.delete(ev.id);
    }
  });
  return list.map((ev) => {
    const done = seen.includes(`road:${era}:${ev.id}`);
    return <group key={ev.id} position={[origin[0] + ev.side * 6.4, 0, origin[1] + ev.z]} rotation-y={ev.side > 0 ? -Math.PI / 2 + 0.35 : Math.PI / 2 - 0.35}>
      {[-1.1, 1.1].map((px) => <mesh key={px} position={[px, 1.2, -0.05]}><boxGeometry args={[0.1, 2.4, 0.1]} /><meshStandardMaterial color="#374151" metalness={0.6} /></mesh>)}
      <mesh position={[0, 2.75, -0.08]}><boxGeometry args={[2.7, 1.3, 0.08]} /><meshStandardMaterial color="#0f172a" roughness={0.5} /></mesh>
      <mesh position={[0, 2.12, -0.03]}><boxGeometry args={[2.7, 0.05, 0.05]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={done ? 0.6 : 1.6} toneMapped={false} /></mesh>
      <Text font={TITLE} position={[0, 3.18, 0]} fontSize={0.15} color={color} anchorX="center" maxWidth={2.5}>{ev.date.toUpperCase()}</Text>
      <Text font={FONT} position={[0, 2.72, 0]} fontSize={0.17} color="white" anchorX="center" anchorY="middle" textAlign="center" maxWidth={2.45} lineHeight={1.1}>{ev.title}</Text>
      <Text font={FONT} position={[0, 2.25, 0]} fontSize={0.1} color="#94a3b8" anchorX="center">{done ? "ÉCOUTÉ À LA RADIO" : "PASSEZ DEVANT · RADIO"}</Text>
    </group>;
  });
}
