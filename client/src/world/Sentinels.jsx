// Third-person shooter combat: ORACLE's sentinel drones hunt the Archivist wherever ORACLE is
// in control (the museum after the collapse, the 2030 / 2034 eras, the 2033 finale).
// They strafe, fire slow red bolts the player can dodge, and take three chrono-beam hits.
// Client-only (each player fights their own drones), never blocks progress: when the shield
// breaks the player is re-synchronised a few metres back and keeps going.
// Calm play style: drones never shoot. They are machines only: no people are ever targeted.
import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { award, banner } from "../game/progress.js";
import { registerTarget, playerPos } from "./targets.js";
import { camFx } from "./cinematic.js";
import { input } from "../state/input.js";
import { roomCenterZ, LAYOUT } from "@shared/game.js";
import { expeditionOrigin } from "@shared/expeditions.js";
import { combat } from "./combat.js";
import { debris } from "./Particles.jsx";

const POOL = 4, BOLTS = 14, BOLT_SPEED = 11;
const drones = Array.from({ length: POOL }, (_, i) => ({ i, alive: false, hp: 3, pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: 0, fireIn: 2, flash: 0, die: 0, home: new THREE.Vector3() }));
const bolts = Array.from({ length: BOLTS }, () => ({ on: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0 }));
const tmp = new THREE.Vector3();

// Where ORACLE has drones right now (or null)
function zone(s) {
  const style = s.settings.playStyle, max = style === "challenge" ? 4 : style === "calm" ? 2 : 3;
  if (s.cinematic || s.endingOpen || s.photo) return null;
  if (s.escale === "finale") return combat.finaleRun ? { cx: 1500, cz: 400, hw: 24, hd: 24, max, every: 6 } : null;
  if (s.escale) return null;
  if (s.expedition != null) {
    const p = s.game.expeditions?.[s.expedition];
    if (s.expedition < 2 || !p?.started || p.completed) return null;
    const [ox, oz] = expeditionOrigin(s.expedition);
    return { cx: ox, cz: oz, hw: 28, hd: 28, max: max - 1, every: 10 };
  }
  const g = s.game;
  // the atrium: harmless training drones before ORACLE turns hostile
  if (playerPos.z > 1.5) return g.phase === "PAST" && !g.ending ? { cx: 0, cz: 11, hw: 12, hd: 8, max: 2, every: 5, ceil: 8, train: true } : null;
  if (g.phase === "PAST" || g.ending || s.currentRoom < 2) return null;
  return { cx: 0, cz: roomCenterZ(s.currentRoom), hw: LAYOUT.roomW / 2 - 2, hd: LAYOUT.roomD / 2 - 3, max: Math.min(max, 3), every: 9, ceil: LAYOUT.roomH - 1 };
}

function spawn(d, z) {
  d.train = !!z.train;
  // appear away from the player, inside the zone, high up
  for (let k = 0; k < 8; k++) {
    const x = z.cx + (Math.random() * 2 - 1) * z.hw, zz = z.cz + (Math.random() * 2 - 1) * z.hd;
    if (Math.hypot(x - playerPos.x, zz - playerPos.z) > 9 || k === 7) { d.pos.set(x, Math.min(z.ceil ?? 9, 4 + Math.random() * 2.5), zz); break; }
  }
  d.home.copy(d.pos); d.alive = true; d.hp = 3; d.t = Math.random() * 10; d.fireIn = 2.5 + Math.random() * 2; d.die = 0; d.vel.set(0, 0, 0);
  sfx("glitch", { vol: 0.25, x: d.pos.x, z: d.pos.z });
}

function hurtPlayer(dmg) {
  const s = useStore.getState();
  if (s.hp <= 0 || performance.now() < (combat.invulnUntil || 0)) return; // dodging: the bolt misses
  const hp = Math.max(0, s.hp - dmg);
  combat.lastHurt = performance.now(); camFx.shake = Math.max(camFx.shake, 0.6);
  sfx("hurt", { vol: 0.6 });
  useStore.setState({ hp, hurtAt: performance.now() });
  if (hp === 0) {
    banner({ kicker: "BOUCLIER BRISÉ", title: "RESYNCHRONISATION", sub: "ORACLE ne vous efface pas si facilement. Visez les drones (clic ou F) et esquivez leurs tirs.", style: "combo" }, 3500);
    // a few metres back, away from the drones: progress is never lost
    const z = zone(s);
    input.respawnAt = z ? [z.cx, z.cz + z.hd * 0.8] : null;
    input.respawn = true;
    combat.killStreak = 0;
    for (const b of bolts) b.on = false;
    setTimeout(() => useStore.setState({ hp: 100 }), 600);
  }
}

export default function Sentinels() {
  const meshes = useRef([]), boltMeshes = useRef([]);
  const next = useRef(3);

  useEffect(() => {
    const offs = drones.map((d) => registerTarget(`sentinel-${d.i}`, {
      pos: d.pos, radius: 0.75, get label() { return d.train ? "Drone d'entraînement" : "Drone d'ORACLE"; }, enabled: () => d.alive && d.die === 0,
      hit: () => {
        d.hp--; d.flash = 1; combat.hitAt = performance.now();
        if (d.hp > 0) { sfx("glitch", { vol: 0.35, x: d.pos.x, z: d.pos.z }); return; }
        d.die = 0.001; combat.killAt = performance.now(); combat.kills++; combat.killStreak++;
        debris(d.pos.x, d.pos.y, d.pos.z, 10, playerPos.y || 0);
        sfx("explode", { x: d.pos.x, z: d.pos.z, vol: 0.8 }); camFx.shake = Math.max(camFx.shake, 0.35);
        award(d.train ? 50 : 250, d.train ? "Entraînement" : combat.killStreak >= 3 ? `Série x${combat.killStreak}` : "Drone abattu");
        if (d.train) { combat.killStreak = 0; return; }
        if (combat.killStreak === 5) banner({ kicker: "SÉRIE", title: "CINQ DRONES", sub: "ORACLE recalcule. Il ne vous avait pas prévu.", style: "combo" }, 2400);
      }
    }));
    return () => { offs.forEach((f) => f()); drones.forEach((d) => (d.alive = false)); bolts.forEach((b) => (b.on = false)); };
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05), s = useStore.getState(), z = zone(s);
    const calm = s.settings.playStyle === "calm", reduced = s.settings.reducedMotion;
    const paused = !!(s.caption?.speaker === "Épilogue" || s.game.pendingBeat || s.plaque || s.encounter || s.puzzlePanel != null || s.showTravel || s.showJournal || s.tnFact || s.letter || s.credits || s.npcChat || s.interior);
    // shield regenerates after a short breather
    if (s.hp < 100 && s.hp > 0 && performance.now() - combat.lastHurt > 4000) useStore.setState({ hp: Math.min(100, s.hp + dt * 18) });

    if (!z) { drones.forEach((d) => (d.alive = false)); bolts.forEach((b) => (b.on = false)); }
    else if (!paused) {
      next.current -= dt;
      const alive = drones.filter((d) => d.alive).length;
      if (next.current <= 0 && alive < z.max) { const d = drones.find((x) => !x.alive); if (d) spawn(d, z); next.current = z.every * (0.7 + Math.random() * 0.6); }
    }

    const P = tmp.set(playerPos.x, (playerPos.y || 0) + 1.3, playerPos.z);
    drones.forEach((d, n) => {
      const g = meshes.current[n];
      if (!g) return;
      g.visible = d.alive;
      if (!d.alive) return;
      if (d.die > 0) { // spin and fall, then vanish
        d.die += dt; d.pos.y -= dt * 6 * d.die; g.rotation.x += dt * 9; g.scale.setScalar(Math.max(0.01, 1 - d.die * 0.8));
        g.position.copy(d.pos);
        if (d.die > 1.1) { d.alive = false; g.scale.setScalar(1); g.rotation.set(0, 0, 0); }
        return;
      }
      if (!paused) {
        d.t += dt;
        // orbit the player at a distance, bobbing, staying inside the zone
        const dx = d.pos.x - P.x, dz = d.pos.z - P.z, dist = Math.hypot(dx, dz) || 1;
        const want = 8 + Math.sin(d.t * 0.7 + n) * 2;
        const radial = (dist - want) * -0.9, tang = 2.2 * (n % 2 ? 1 : -1);
        d.vel.x += ((dx / dist) * radial + (-dz / dist) * tang - d.vel.x) * dt * 2;
        d.vel.z += ((dz / dist) * radial + (dx / dist) * tang - d.vel.z) * dt * 2;
        d.pos.x = THREE.MathUtils.clamp(d.pos.x + d.vel.x * dt, z.cx - z.hw, z.cx + z.hw);
        d.pos.z = THREE.MathUtils.clamp(d.pos.z + d.vel.z * dt, z.cz - z.hd, z.cz + z.hd);
        d.pos.y = d.home.y + Math.sin(d.t * 1.7) * 0.5;
        // fire a slow bolt (telegraphed: the eye glows white just before)
        d.fireIn -= dt;
        if (!calm && !d.train && d.fireIn <= 0 && dist < 22) {
          const b = bolts.find((x) => !x.on);
          if (b) {
            b.on = true; b.life = 4; b.pos.copy(d.pos);
            b.vel.copy(P).sub(d.pos).normalize().multiplyScalar(BOLT_SPEED * (s.settings.playStyle === "challenge" ? 1.3 : 1));
            sfx("tick", { x: d.pos.x, z: d.pos.z });
          }
          d.fireIn = (s.settings.playStyle === "challenge" ? 1.8 : 2.8) + Math.random() * 1.5;
        }
      }
      g.position.copy(d.pos);
      g.lookAt(P.x, d.pos.y, P.z);
      d.flash = Math.max(0, d.flash - dt * 5);
      const eye = g.children[1].material;
      const warn = !calm && !d.train && d.fireIn < 0.45;
      eye.color.set(d.flash > 0 ? "#ffffff" : d.train ? "#22d3ee" : warn ? "#fecaca" : "#ef4444");
      eye.emissive.copy(eye.color);
      g.children[0].rotation.z += dt * (reduced ? 1 : 4);
    });

    bolts.forEach((b, n) => {
      const m = boltMeshes.current[n];
      if (!m) return;
      m.visible = b.on;
      if (!b.on || paused) return;
      b.pos.addScaledVector(b.vel, dt); b.life -= dt;
      m.position.copy(b.pos);
      if (b.pos.distanceTo(P) < 0.75) { b.on = false; hurtPlayer(s.settings.playStyle === "challenge" ? 20 : 13); }
      else if (b.life <= 0 || b.pos.y < 0) b.on = false;
    });
  });

  return <group>
    {drones.map((d, n) => <group key={n} ref={(el) => (meshes.current[n] = el)} visible={false}>
      <mesh><torusGeometry args={[0.55, 0.07, 8, 24]} /><meshStandardMaterial color="#334155" metalness={0.9} roughness={0.25} /></mesh>
      <mesh position={[0, 0, 0.12]}><sphereGeometry args={[0.28, 16, 12]} /><meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={2.2} toneMapped={false} /></mesh>
      <mesh position={[0, 0, -0.05]}><sphereGeometry args={[0.4, 14, 10]} /><meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} /></mesh>
      <mesh position={[0.62, 0, 0]}><boxGeometry args={[0.35, 0.04, 0.18]} /><meshStandardMaterial color="#64748b" metalness={0.8} /></mesh>
      <mesh position={[-0.62, 0, 0]}><boxGeometry args={[0.35, 0.04, 0.18]} /><meshStandardMaterial color="#64748b" metalness={0.8} /></mesh>
    </group>)}
    {bolts.map((_, n) => <mesh key={n} ref={(el) => (boltMeshes.current[n] = el)} visible={false}>
      <sphereGeometry args={[0.16, 10, 8]} /><meshBasicMaterial color="#ff5470" toneMapped={false} />
    </mesh>)}
  </group>;
}
