// The hero: "l'Archiviste", a young Tunisian time-runner (olive skin, dark curly hair, short beard,
// red-white-blue fouta scarf) in a long field coat with a glowing chrono-core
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
    scarf: new THREE.MeshStandardMaterial({ color: "#c81e2c", roughness: 0.9, side: THREE.DoubleSide, transparent: true }),
    // human, Tunisian features: warm olive-brown skin, dark curly hair, short beard, dark eyes
    skin: new THREE.MeshStandardMaterial({ color: "#a8754f", roughness: 0.62, transparent: true }),
    lip: new THREE.MeshStandardMaterial({ color: "#7a4634", roughness: 0.6, transparent: true }),
    hair: new THREE.MeshStandardMaterial({ color: "#1a120d", roughness: 0.95, transparent: true }),
    eyeW: new THREE.MeshStandardMaterial({ color: "#f3efe6", roughness: 0.3, transparent: true }),
    iris: new THREE.MeshStandardMaterial({ color: "#2b1a10", roughness: 0.2, transparent: true }),
    stripe: new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.9, side: THREE.DoubleSide, transparent: true }),
    blue: new THREE.MeshStandardMaterial({ color: "#1d5fa8", roughness: 0.8, transparent: true })
  }), [color]);
  for (const mat of Object.values(m)) { mat.opacity = Math.min(mat === m.visor ? 0.95 : 1, opacity); mat.depthWrite = opacity > 0.95; }
  // curly hair: a cap of small bumps, fixed pseudo-random layout
  const curls = useMemo(() => {
    const out = [];
    for (let i = 0; i < 46; i++) {
      const u = (i * 0.618034) % 1, v = (i * 0.381966 + 0.13) % 1;
      const th = u * Math.PI * 2, ph = 0.12 + v * 1.05; // top and back of the head
      const x = Math.sin(ph) * Math.cos(th), y = Math.cos(ph), z = Math.sin(ph) * Math.sin(th);
      if (z < -0.35 && y < 0.6) continue; // keep the face and forehead clear
      out.push([x * 0.158, y * 0.17 + 0.03, z * 0.162, 0.034 + ((i * 7) % 5) * 0.003]);
    }
    return out;
  }, []);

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
            {[-0.06, -0.2, -0.34].map((y, i) => <mesh key={y} position={[0, y, 0.006 + (y * -0.15)]} rotation-x={0.15} material={i === 1 ? m.blue : m.stripe}><boxGeometry args={[0.092, 0.018, 0.017]} /></mesh>)}
          </group>
          {[0.045, -0.045].map((y, i) => <mesh key={y} position={[0, 0.55 + y * 0.6, 0]} rotation-x={Math.PI / 2} material={i ? m.blue : m.stripe}><torusGeometry args={[0.135, 0.012, 6, 18]} /></mesh>)}
          {/* back: chrono-core */}
          <group position={[0, 0.32, 0.25]}>
            <mesh rotation-x={Math.PI / 2} material={m.dark}><cylinderGeometry args={[0.16, 0.16, 0.1, 18]} /></mesh>
            <mesh name="core" position={[0, 0, 0.06]} material={m.glow}><torusGeometry args={[0.11, 0.022, 8, 28]} /></mesh>
            <mesh position={[0, 0, 0.06]} material={m.glow}><sphereGeometry args={[0.045, 10, 8]} /></mesh>
          </group>
          {/* shoulder plates */}
          {[-1, 1].map((s) => <mesh key={s} position={[s * 0.27, 0.5, 0]} rotation-z={s * -0.35} material={m.armor}><boxGeometry args={[0.18, 0.07, 0.24]} /></mesh>)}

          {/* head: a human face (Tunisian features), curly hair, short beard, comms earpiece */}
          <mesh position={[0, 0.6, 0]} material={m.skin}><cylinderGeometry args={[0.065, 0.075, 0.12, 12]} /></mesh>
          <group name="head" position={[0, 0.7, 0]}>
            <mesh scale={[0.93, 1.1, 1]} material={m.skin}><sphereGeometry args={[0.15, 22, 18]} /></mesh>
            {/* jaw and chin */}
            <mesh position={[0, -0.07, -0.035]} scale={[0.85, 0.7, 0.9]} material={m.skin}><sphereGeometry args={[0.12, 16, 12]} /></mesh>
            {/* short beard following the jaw */}
            <mesh position={[0, -0.085, -0.04]} scale={[0.9, 0.62, 0.92]} material={m.hair}><sphereGeometry args={[0.122, 16, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55]} /></mesh>
            <mesh position={[0, -0.045, -0.142]} material={m.hair}><boxGeometry args={[0.07, 0.014, 0.012]} /></mesh>
            <mesh position={[0, -0.068, -0.143]} material={m.lip}><boxGeometry args={[0.05, 0.012, 0.01]} /></mesh>
            {/* nose */}
            <mesh position={[0, 0.0, -0.15]} rotation-x={-0.25} material={m.skin}><coneGeometry args={[0.022, 0.07, 8]} /></mesh>
            <mesh position={[0, -0.022, -0.155]} material={m.skin}><sphereGeometry args={[0.02, 8, 6]} /></mesh>
            {/* eyes, thick brows */}
            {[-1, 1].map((sx) => <group key={sx} position={[sx * 0.05, 0.035, -0.128]}>
              <mesh scale={[1.25, 0.8, 0.6]} material={m.eyeW}><sphereGeometry args={[0.019, 10, 8]} /></mesh>
              <mesh position={[0, 0, -0.009]} material={m.iris}><sphereGeometry args={[0.011, 8, 6]} /></mesh>
              <mesh position={[0, 0.032, -0.006]} rotation-z={sx * -0.12} material={m.hair}><boxGeometry args={[0.055, 0.013, 0.014]} /></mesh>
            </group>)}
            {/* ears */}
            {[-1, 1].map((sx) => <mesh key={sx} position={[sx * 0.142, 0.01, 0.005]} scale={[0.4, 1, 0.7]} material={m.skin}><sphereGeometry args={[0.035, 8, 6]} /></mesh>)}
            {/* dark curly hair */}
            <mesh position={[0, 0.03, 0.012]} scale={[0.98, 1.02, 1.02]} material={m.hair}><sphereGeometry args={[0.155, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52]} /></mesh>
            {curls.map(([x, y, z, r], i) => <mesh key={i} position={[x, y, z]} material={m.hair}><sphereGeometry args={[r, 6, 5]} /></mesh>)}
            {/* chrono comms earpiece */}
            <mesh position={[0.15, 0.0, 0.0]} rotation-z={Math.PI / 2} material={m.dark}><cylinderGeometry args={[0.03, 0.03, 0.025, 12]} /></mesh>
            <mesh name="visor" position={[0.165, 0.0, 0.0]} rotation-z={Math.PI / 2} material={m.glow}><torusGeometry args={[0.022, 0.005, 6, 16]} /></mesh>
          </group>

          {/* left arm swings */}
          <group name="armL" position={[-0.31, 0.47, 0]}>
            <mesh position={[0, -0.15, 0]} material={m.coat}><capsuleGeometry args={[0.07, 0.22, 4, 8]} /></mesh>
            <group name="foreL" position={[0, -0.32, 0]}>
              <mesh position={[0, -0.13, 0]} material={m.suit}><capsuleGeometry args={[0.06, 0.2, 4, 8]} /></mesh>
              <mesh position={[0, -0.14, 0]} material={m.armor}><cylinderGeometry args={[0.068, 0.068, 0.12, 10]} /></mesh>
              <mesh position={[0, -0.3, 0]} material={m.skin}><sphereGeometry args={[0.05, 8, 6]} /></mesh>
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
  // banking into turns, and the dodge: a low forward dive that springs back up
  if (!s.swim) {
    p.rig.rotation.z = THREE.MathUtils.lerp(p.rig.rotation.z, -(s.lean || 0), 0.3);
    if (s.roll > 0) {
      const k = Math.sin(s.roll * Math.PI);
      p.rig.rotation.x = -k * 0.75;
      p.rig.position.y -= k * 0.35;
      p.armL.rotation.x = -1.4 * k; p.thighL.rotation.x = -1.1 * k; p.thighR.rotation.x = 0.3 * k; p.shinL.rotation.x = p.shinR.rotation.x = 1.3 * k;
    }
  }
}
