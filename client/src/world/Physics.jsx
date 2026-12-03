// Lightweight rigid-body physics for set dressing: crates, canisters, debris, orbs. Local only
// (cosmetic, never part of the game state). Bodies are spheres for collision, drawn as their
// real shape; they fall, bounce, slide, tumble, land on furniture, get kicked by the player,
// pushed by the chrono-beam and thrown by explosions, then settle flat and sleep.
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { sfx } from "../audio/sfx.js";

const G = 18, REST = 0.35, AIR = 0.15;
export const bodies = new Set();
let colliders = [];
export const setPhysicsColliders = (list) => { colliders = list; };

const q = new THREE.Quaternion(), axis = new THREE.Vector3(), eul = new THREE.Euler();

function wake(b) { b.sleep = false; b.still = 0; }

export function impulse(b, ix, iy, iz, spin = 4) {
  wake(b);
  b.vx += ix; b.vy += iy; b.vz += iz;
  b.wx += (Math.random() - 0.5) * spin; b.wy += (Math.random() - 0.5) * spin; b.wz += (Math.random() - 0.5) * spin;
}

export function blast(x, y, z, radius, force) {
  for (const b of bodies) {
    const dx = b.x - x, dy = b.y - y, dz = b.z - z, d = Math.hypot(dx, dy, dz);
    if (d > radius) continue;
    const k = force * (1 - d / radius) / Math.max(0.3, d);
    impulse(b, dx * k, Math.abs(dy) * k + force * 0.4 * (1 - d / radius), dz * k, 10);
  }
}

// Shake everything a little (collapse tremor)
export function tremor(force) {
  for (const b of bodies) impulse(b, (Math.random() - 0.5) * force, Math.random() * force, (Math.random() - 0.5) * force, force * 2);
}

// Closest body hit by a ray (direct hits only, no aim assist)
export function rayBodies(o, d, range) {
  let best = null, bestT = range;
  for (const b of bodies) {
    const ox = b.x - o.x, oy = b.y - o.y, oz = b.z - o.z;
    const t = ox * d.x + oy * d.y + oz * d.z;
    if (t < 0 || t > bestT) continue;
    const px = ox - d.x * t, py = oy - d.y * t, pz = oz - d.z * t;
    if (px * px + py * py + pz * pz < b.r * b.r * 1.3) { best = b; bestT = t; }
  }
  return best && { body: best, dist: bestT };
}

function thud(b, speed) {
  if (speed < 2.2 || b.age - b.lastThud < 0.12) return;
  b.lastThud = b.age;
  sfx("thud", { x: b.x, z: b.z, force: Math.min(1, speed / 9), vol: 0.7 });
}

// player: { x, y, z, vx, vz, r }
export function stepPhysics(dt, player) {
  const list = [...bodies];
  for (const b of list) {
    b.age += dt;
    // the player shoves bodies (walk into a crate, it slides; run into it, it flies)
    const pdx = b.x - player.x, pdz = b.z - player.z, pd = Math.hypot(pdx, pdz), min = b.r + player.r;
    if (pd < min && b.y - b.r < player.y + 1.8 && b.y + b.r > player.y) {
      wake(b);
      const nx = pdx / (pd || 1), nz = pdz / (pd || 1), push = min - pd;
      b.x += nx * push; b.z += nz * push;
      const pv = Math.max(1.5, player.vx * nx + player.vz * nz);
      b.vx += nx * pv * 0.9; b.vz += nz * pv * 0.9; b.vy += pv * 0.12;
      b.wx += nz * pv; b.wz -= nx * pv;
    }
    if (b.sleep) continue;

    b.vy -= G * dt;
    const drag = 1 - AIR * dt;
    b.vx *= drag; b.vz *= drag;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    let ground = 0;

    // furniture and walls (boxes with a height)
    for (const c of colliders) {
      if (b.y - b.r >= c.h) continue;
      const cx = Math.max(c.minX, Math.min(b.x, c.maxX)), cz = Math.max(c.minZ, Math.min(b.z, c.maxZ));
      const dx = b.x - cx, dz = b.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= b.r * b.r) continue;
      // came from above a low box: land on top of it
      if (c.h < 3 && b.y - b.r > c.h - 0.25 && b.vy <= 0) { ground = Math.max(ground, c.h); continue; }
      const d = Math.sqrt(d2) || 0.0001;
      let nx = dx / d, nz = dz / d;
      if (d2 < 1e-6) { nx = Math.sign(b.x - (c.minX + c.maxX) / 2) || 1; nz = 0; }
      b.x += nx * (b.r - d); b.z += nz * (b.r - d);
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) { thud(b, -vn); b.vx -= (1 + REST) * vn * nx; b.vz -= (1 + REST) * vn * nz; }
    }

    // floor (or the top of whatever it landed on)
    if (b.y - b.r < ground) {
      b.y = ground + b.r;
      if (b.vy < 0) { thud(b, -b.vy); b.vy = -b.vy * REST; if (b.vy < 1) b.vy = 0; }
      const fr = Math.max(0, 1 - 5 * dt);
      b.vx *= fr; b.vz *= fr;
      b.wx *= Math.max(0, 1 - 6 * dt); b.wy *= Math.max(0, 1 - 6 * dt); b.wz *= Math.max(0, 1 - 6 * dt);
      b.onGround = true;
    } else b.onGround = false;

    // tumble
    const w = Math.hypot(b.wx, b.wy, b.wz);
    if (w > 1e-3) {
      axis.set(b.wx / w, b.wy / w, b.wz / w);
      q.setFromAxisAngle(axis, w * dt);
      b.q.premultiply(q);
    }
    // settle flat (keeps the yaw) when resting
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    if (b.onGround && speed < 1.2 && b.flat) {
      eul.setFromQuaternion(b.q, "YXZ");
      q.setFromEuler(eul.set(0, eul.y, 0, "YXZ"));
      b.q.slerp(q, Math.min(1, dt * 6));
    }
    if (speed < 0.06 && w < 0.1 && b.onGround) { if ((b.still += dt) > 0.6) b.sleep = true; } else b.still = 0;
  }

  // body vs body (spheres)
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], c = list[j];
      if (a.sleep && c.sleep) continue;
      const dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z, d = Math.hypot(dx, dy, dz), min = a.r + c.r;
      if (d >= min || d < 1e-5) continue;
      const nx = dx / d, ny = dy / d, nz = dz / d, push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push; a.z -= nz * push;
      c.x += nx * push; c.y += ny * push; c.z += nz * push;
      const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny + (c.vz - a.vz) * nz;
      if (rv < 0) {
        const j2 = -(1 + REST) * rv / 2;
        a.vx -= j2 * nx; a.vy -= j2 * ny; a.vz -= j2 * nz;
        c.vx += j2 * nx; c.vy += j2 * ny; c.vz += j2 * nz;
        if (-rv > 1) { wake(a); wake(c); thud(a, -rv); }
      }
    }
  }

  for (const b of list) {
    if (!b.mesh) continue;
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.quaternion.copy(b.q);
  }
}

// ── shapes ──
const SHAPES = {
  crate: { r: 0.32, flat: true }, canister: { r: 0.26, flat: true }, orb: { r: 0.24, flat: false },
  debris: { r: 0.3, flat: false }, server: { r: 0.3, flat: true }, barrel: { r: 0.34, flat: true }, pot: { r: 0.27, flat: true }
};

function Shape({ type, color }) {
  const m = useMemo(() => ({
    base: new THREE.MeshStandardMaterial({ color: type === "barrel" ? "#7c2d12" : type === "pot" ? "#9a6b4b" : "#334155", metalness: 0.5, roughness: 0.55 }),
    glow: new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4, toneMapped: false })
  }), [type, color]);
  switch (type) {
    case "crate": return <group>
      <mesh material={m.base} castShadow><boxGeometry args={[0.6, 0.6, 0.6]} /></mesh>
      <mesh material={m.glow}><boxGeometry args={[0.62, 0.05, 0.62]} /></mesh>
    </group>;
    case "canister": return <group>
      <mesh material={m.base} castShadow><cylinderGeometry args={[0.2, 0.2, 0.52, 14]} /></mesh>
      <mesh material={m.glow}><cylinderGeometry args={[0.205, 0.205, 0.12, 14]} /></mesh>
    </group>;
    case "orb": return <mesh material={m.glow}><icosahedronGeometry args={[0.24, 1]} /></mesh>;
    case "debris": return <mesh material={m.base} castShadow><dodecahedronGeometry args={[0.3, 0]} /></mesh>;
    case "server": return <group>
      <mesh material={m.base} castShadow><boxGeometry args={[0.55, 0.16, 0.62]} /></mesh>
      <mesh position={[0, 0, -0.32]} material={m.glow}><boxGeometry args={[0.4, 0.04, 0.01]} /></mesh>
    </group>;
    case "barrel": return <group>
      <mesh material={m.base} castShadow><cylinderGeometry args={[0.3, 0.3, 0.66, 14]} /></mesh>
      {[-0.2, 0.2].map((y) => <mesh key={y} position={[0, y, 0]} material={m.glow}><torusGeometry args={[0.3, 0.015, 6, 20]} /></mesh>)}
    </group>;
    case "pot": return <group>
      <mesh material={m.base} castShadow><cylinderGeometry args={[0.25, 0.18, 0.4, 12]} /></mesh>
      <mesh position={[0, 0.3, 0]} material={new THREE.MeshStandardMaterial({ color: "#4d7c0f" })}><icosahedronGeometry args={[0.22, 0]} /></mesh>
    </group>;
    default: return null;
  }
}

// One physical object. Spawned in place (world coordinates); lives while mounted.
export function PhysBody({ type, pos, color = "#38bdf8", vel }) {
  const ref = useRef();
  useEffect(() => {
    const s = SHAPES[type] || SHAPES.crate;
    const b = {
      x: pos[0], y: pos[1] ?? s.r, z: pos[2], vx: vel?.[0] || 0, vy: vel?.[1] || 0, vz: vel?.[2] || 0,
      wx: 0, wy: 0, wz: 0, r: s.r, flat: s.flat, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6.28, 0)),
      mesh: ref.current, sleep: !vel, still: 0, age: 0, lastThud: -1, onGround: false
    };
    if (vel) b.wx = (Math.random() - 0.5) * 12, b.wz = (Math.random() - 0.5) * 12;
    bodies.add(b);
    ref.current.position.set(b.x, b.y, b.z);
    ref.current.quaternion.copy(b.q);
    return () => bodies.delete(b);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <group ref={ref}><Shape type={type} color={color} /></group>;
}
