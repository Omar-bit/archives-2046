// The hero: "l'Archiviste", a time-runner in a long field coat with a glowing chrono-core
// on the back and the chrono-device on the right forearm. Built from primitives but jointed
// (hips, knees, shoulders, elbows, head) so it can walk, run, jump, breathe and recoil.
// Local and remote players share it; animateBody() drives the joints every frame.
import { forwardRef, useMemo } from "react";
import * as THREE from "three";

export const Body = forwardRef(function Body({ color, opacity = 1 }, ref) {
  const m = useMemo(() => ({
    suit: new THREE.MeshStandardMaterial({ color: "#1f2937", metalness: 0.55, roughness: 0.45, transparent: true }),
    armor: new THREE.MeshStandardMaterial({ color: "#64748b", metalness: 0.8, roughness: 0.3, transparent: true }),
    coat: new THREE.MeshStandardMaterial({ color: "#2a2f3d", metalness: 0.1, roughness: 0.85, side: THREE.DoubleSide, transparent: true }),
    dark: new THREE.MeshStandardMaterial({ color: "#0b0f19", metalness: 0.7, roughness: 0.25, transparent: true }),
    glow: new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, toneMapped: false, transparent: true }),
    visor: new THREE.MeshStandardMaterial({ color: "#0b1220", emissive: color, emissiveIntensity: 0.9, metalness: 1, roughness: 0.05, transparent: true, opacity: 0.95 }),
    scarf: new THREE.MeshStandardMaterial({ color: "#b45309", roughness: 0.9, side: THREE.DoubleSide, transparent: true })
  }), [color]);
  for (const mat of Object.values(m)) { mat.opacity = Math.min(mat === m.visor ? 0.95 : 1, opacity); mat.depthWrite = opacity > 0.95; }

  const leg = (side) => (
    <group name={`thigh${side}`} position={[side === "L" ? -0.13 : 0.13, 0.95, 0]}>
      <mesh position={[0, -0.22, 0]} material={m.suit}><capsuleGeometry args={[0.1, 0.3, 4, 10]} /></mesh>
      <mesh position={[0, -0.2, -0.09]} material={m.armor}><boxGeometry args={[0.15, 0.22, 0.04]} /></mesh>
      <group name={`shin${side}`} position={[0, -0.45, 0]}>
        <mesh position={[0, -0.02, -0.07]} material={m.armor}><sphereGeometry args={[0.075, 10, 8]} /></mesh>
        <mesh position={[0, -0.2, 0]} material={m.suit}><capsuleGeometry args={[0.085, 0.28, 4, 10]} /></mesh>
        <mesh position={[0, -0.42, -0.05]} material={m.dark}><boxGeometry args={[0.17, 0.13, 0.3]} /></mesh>
        <mesh position={[0, -0.36, -0.2]} material={m.glow}><boxGeometry args={[0.12, 0.02, 0.02]} /></mesh>
      </group>
    </group>
  );

  return (
    <group ref={ref}>
      <group name="rig">
        {leg("L")}{leg("R")}
        {/* pelvis, belt */}
        <mesh position={[0, 0.99, 0]} material={m.suit}><boxGeometry args={[0.36, 0.18, 0.22]} /></mesh>
        <mesh position={[0, 1.06, 0]} rotation-x={Math.PI / 2} material={m.dark}><torusGeometry args={[0.2, 0.035, 6, 24]} /></mesh>
        <mesh position={[0, 1.06, -0.21]} material={m.glow}><boxGeometry args={[0.08, 0.05, 0.02]} /></mesh>
        {/* long coat tails, pivot at the waist */}
        <group name="coatB" position={[0, 1.08, 0.13]}>
          <mesh position={[0, -0.34, 0.02]} material={m.coat}><boxGeometry args={[0.46, 0.68, 0.03]} /></mesh>
          <mesh position={[0, -0.67, 0.035]} material={m.glow}><boxGeometry args={[0.44, 0.015, 0.01]} /></mesh>
        </group>
        {[-1, 1].map((s) => (
          <group key={s} name={s < 0 ? "coatL" : "coatR"} position={[s * 0.2, 1.08, -0.04]}>
            <mesh position={[s * 0.02, -0.3, 0]} material={m.coat}><boxGeometry args={[0.03, 0.6, 0.26]} /></mesh>
          </group>
        ))}

        {/* upper body pivots at the waist (lean, breathing, recoil) */}
        <group name="chest" position={[0, 1.08, 0]}>
          <mesh position={[0, 0.27, 0]} material={m.coat}><capsuleGeometry args={[0.23, 0.3, 6, 14]} /></mesh>
          <mesh position={[0, 0.3, -0.17]} material={m.armor}><boxGeometry args={[0.32, 0.3, 0.08]} /></mesh>
          <mesh position={[0, 0.3, -0.215]} material={m.glow}><boxGeometry args={[0.02, 0.24, 0.01]} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position={[s * 0.11, 0.38, -0.215]} material={m.glow}><boxGeometry args={[0.07, 0.015, 0.01]} /></mesh>)}
          {/* collar + scarf */}
          <mesh position={[0, 0.55, 0]} rotation-x={Math.PI / 2} material={m.scarf}><torusGeometry args={[0.13, 0.05, 6, 16]} /></mesh>
          <group name="scarf" position={[0.07, 0.55, 0.12]}>
            <mesh position={[0, -0.18, 0.02]} rotation-x={0.15} material={m.scarf}><boxGeometry args={[0.09, 0.38, 0.015]} /></mesh>
          </group>
          {/* back: chrono-core */}
          <group position={[0, 0.32, 0.25]}>
            <mesh rotation-x={Math.PI / 2} material={m.dark}><cylinderGeometry args={[0.16, 0.16, 0.1, 18]} /></mesh>
            <mesh name="core" position={[0, 0, 0.06]} material={m.glow}><torusGeometry args={[0.11, 0.022, 8, 28]} /></mesh>
            <mesh position={[0, 0, 0.06]} material={m.glow}><sphereGeometry args={[0.045, 10, 8]} /></mesh>
          </group>
          {/* shoulder plates */}
          {[-1, 1].map((s) => <mesh key={s} position={[s * 0.27, 0.5, 0]} rotation-z={s * -0.35} material={m.armor}><boxGeometry args={[0.18, 0.07, 0.24]} /></mesh>)}

          {/* head: helmet, wraparound visor, antenna */}
          <group name="head" position={[0, 0.7, 0]}>
            <mesh scale={[1, 1.1, 1.05]} material={m.suit}><sphereGeometry args={[0.165, 18, 14]} /></mesh>
            <mesh position={[0, 0.01, -0.02]} rotation-y={Math.PI} material={m.visor}>
              <sphereGeometry args={[0.17, 20, 10, -1.25, 2.5, 1.15, 0.62]} />
            </mesh>
            <mesh position={[0, 0.02, -0.168]} material={m.glow}><boxGeometry args={[0.2, 0.012, 0.01]} /></mesh>
            <mesh position={[0.12, 0.17, 0.04]} rotation-z={-0.3} material={m.dark}><cylinderGeometry args={[0.008, 0.008, 0.2, 5]} /></mesh>
            <mesh position={[0.15, 0.27, 0.04]} material={m.glow}><sphereGeometry args={[0.018, 8, 6]} /></mesh>
          </group>

          {/* left arm swings */}
          <group name="armL" position={[-0.31, 0.47, 0]}>
            <mesh position={[0, -0.15, 0]} material={m.coat}><capsuleGeometry args={[0.07, 0.22, 4, 8]} /></mesh>
            <group name="foreL" position={[0, -0.32, 0]}>
              <mesh position={[0, -0.13, 0]} material={m.suit}><capsuleGeometry args={[0.06, 0.2, 4, 8]} /></mesh>
              <mesh position={[0, -0.14, 0]} material={m.armor}><cylinderGeometry args={[0.068, 0.068, 0.12, 10]} /></mesh>
              <mesh position={[0, -0.3, 0]} material={m.dark}><sphereGeometry args={[0.055, 8, 6]} /></mesh>
            </group>
          </group>
          {/* right arm aims the chrono-device forward */}
          <group name="armR" position={[0.31, 0.47, 0]} rotation-x={1.35}>
            <mesh position={[0, -0.15, 0]} material={m.coat}><capsuleGeometry args={[0.07, 0.22, 4, 8]} /></mesh>
            <group name="foreR" position={[0, -0.32, 0]}>
              <mesh position={[0, -0.1, 0]} material={m.suit}><capsuleGeometry args={[0.06, 0.16, 4, 8]} /></mesh>
              {/* chrono-device: housing, spinning rings, emitter */}
              <mesh position={[0, -0.2, 0]} material={m.dark}><cylinderGeometry args={[0.075, 0.09, 0.26, 12]} /></mesh>
              <mesh name="gunRing" position={[0, -0.2, 0]} material={m.glow}><torusGeometry args={[0.1, 0.014, 6, 24]} /></mesh>
              <mesh name="gunRing2" position={[0, -0.27, 0]} material={m.glow}><torusGeometry args={[0.085, 0.01, 6, 24]} /></mesh>
              <mesh position={[0, -0.36, 0]} material={m.armor}><cylinderGeometry args={[0.03, 0.05, 0.08, 10]} /></mesh>
              <mesh name="muzzleGlow" position={[0, -0.41, 0]} material={m.glow}><sphereGeometry args={[0.03, 10, 8]} /></mesh>
              <mesh position={[0.07, -0.18, 0]} material={m.glow}><boxGeometry args={[0.015, 0.14, 0.03]} /></mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
});

// Where the beam leaves the chrono-device, relative to the avatar (before yaw rotation)
export const MUZZLE = new THREE.Vector3(0.31, 1.46, -0.76);

// Pose the rig. s: { t, phase (walk cycle, rad), move 0..1, run 0..1, air (bool), vy,
// recoil 0..1, land 0..1, reduced }
export function animateBody(root, s) {
  if (!root) return;
  let p = root.userData.parts;
  if (!p) {
    p = root.userData.parts = {};
    root.traverse((o) => { if (o.name) p[o.name] = o; });
  }
  const r = s.reduced;
  const mv = r ? 0 : s.move, run = r ? 0 : s.run;
  const sw = Math.sin(s.phase), cw = Math.cos(s.phase);
  const stride = 0.55 + run * 0.35;
  const breath = r ? 0 : Math.sin(s.t * 1.8) * 0.012;

  // legs: hip swing + knee bend on the back swing; tucked in the air
  for (const [side, sign] of [["L", 1], ["R", -1]]) {
    const thigh = p[`thigh${side}`], shin = p[`shin${side}`];
    if (!thigh) continue;
    let hip = sign * sw * stride * mv;
    let knee = Math.max(0, -sign * cw) * (0.9 + run * 0.5) * mv + 0.05;
    if (s.air) { hip = (side === "L" ? -0.5 : 0.25); knee = side === "L" ? 0.9 : 0.4; }
    thigh.rotation.x = -hip;
    shin.rotation.x = knee;
  }
  // body bob, lean into the run, crouch on landing
  const bob = mv * Math.abs(Math.sin(s.phase)) * 0.05 - s.land * 0.12;
  p.rig.position.y = bob;
  p.chest.rotation.x = -(0.08 * mv + 0.18 * run) + s.recoil * 0.12 + breath * 2;
  p.chest.rotation.y = r ? 0 : sw * 0.08 * mv;
  p.chest.position.y = 1.08 + breath;
  p.head.rotation.x = 0.06 * mv + 0.1 * run - s.recoil * 0.05;
  // left arm counter-swings; right arm holds the device, kicks on recoil
  p.armL.rotation.x = s.air ? -1.2 : -sw * (0.6 + run * 0.5) * mv;
  p.armL.rotation.z = s.air ? -0.5 : -0.08;
  p.foreL.rotation.x = -0.25 - mv * 0.35 - run * 0.4;
  p.armR.rotation.x = 1.35 + s.recoil * 0.35 + (r ? 0 : Math.sin(s.t * 1.8) * 0.015);
  p.foreR.rotation.x = -s.recoil * 0.25;
  // cloth: coat tails trail behind with speed and flap with the stride
  const flap = r ? 0 : Math.sin(s.phase * 2) * 0.08 * mv;
  p.coatB.rotation.x = 0.1 + mv * 0.35 + run * 0.4 + flap + (s.air ? Math.min(0.6, Math.max(-0.2, -s.vy * 0.06)) : 0);
  p.coatL.rotation.x = p.coatR.rotation.x = mv * 0.25 + flap;
  p.scarf.rotation.x = 0.2 + mv * 0.6 + run * 0.5 + (r ? 0 : Math.sin(s.t * 6) * 0.08 * (0.3 + mv));
  // chrono-core and device spin faster when moving / firing
  if (!r) {
    p.core.rotation.z += 0.04 + mv * 0.08;
    p.gunRing.rotation.y += 0.05 + s.recoil * 0.6;
    p.gunRing2.rotation.y -= 0.07 + s.recoil * 0.6;
  }
  p.muzzleGlow.scale.setScalar(1 + s.recoil * 3);
  // swimming: body nearly flat, front-crawl arms, flutter kick (overrides the walk pose)
  p.rig.rotation.x = THREE.MathUtils.lerp(p.rig.rotation.x, s.swim ? -1.25 : 0, 0.15);
  if (s.swim) {
    const st = r ? 0 : s.t * (s.move > 0.1 ? 4.2 : 1.6);
    p.rig.position.y = 0.95 + (r ? 0 : Math.sin(st * 2) * 0.04);
    p.armL.rotation.x = -Math.PI + ((st % (Math.PI * 2)) / (Math.PI * 2)) * Math.PI * 2;
    p.armR.rotation.x = -Math.PI + (((st + Math.PI) % (Math.PI * 2)) / (Math.PI * 2)) * Math.PI * 2;
    p.foreL.rotation.x = p.foreR.rotation.x = -0.2;
    for (const [side, sign] of [["L", 1], ["R", -1]]) {
      p[`thigh${side}`].rotation.x = sign * Math.sin(st * 3) * 0.35;
      p[`shin${side}`].rotation.x = 0.15;
    }
    p.head.rotation.x = -0.9;
  }
}
