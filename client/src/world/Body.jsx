// Player avatar (local and remote): a stylised "chrono-suit" built from primitives,
// with a glowing visor and a chrono-device on the right arm. No rig: a light walk sway.
import { forwardRef, useMemo } from "react";
import * as THREE from "three";

export const Body = forwardRef(function Body({ color, opacity = 1 }, ref) {
  const { suit, accent } = useMemo(() => ({
    suit: new THREE.MeshStandardMaterial({ color: "#334155", emissive: color, emissiveIntensity: 0.06, metalness: 0.6, roughness: 0.5, transparent: true }),
    accent: new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4, toneMapped: false, transparent: true })
  }), [color]);
  suit.opacity = accent.opacity = opacity;
  suit.depthWrite = accent.depthWrite = opacity > 0.95;
  return (
    <group ref={ref}>
      {/* legs */}
      <mesh name="legL" position={[-0.14, 0.45, 0]} material={suit}><capsuleGeometry args={[0.11, 0.6, 4, 8]} /></mesh>
      <mesh name="legR" position={[0.14, 0.45, 0]} material={suit}><capsuleGeometry args={[0.11, 0.6, 4, 8]} /></mesh>
      {/* torso + belt light */}
      <mesh position={[0, 1.15, 0]} material={suit}><capsuleGeometry args={[0.26, 0.5, 6, 12]} /></mesh>
      <mesh position={[0, 0.95, 0]} rotation={[Math.PI / 2, 0, 0]} material={accent}><torusGeometry args={[0.27, 0.025, 6, 24]} /></mesh>
      {/* head + visor (facing -z) */}
      <mesh position={[0, 1.72, 0]} material={suit}><sphereGeometry args={[0.2, 14, 10]} /></mesh>
      <mesh position={[0, 1.74, -0.16]} material={accent}><boxGeometry args={[0.3, 0.08, 0.08]} /></mesh>
      {/* left arm, right arm holding the chrono-device forward */}
      <mesh position={[-0.36, 1.15, 0]} rotation={[0, 0, 0.12]} material={suit}><capsuleGeometry args={[0.08, 0.5, 4, 8]} /></mesh>
      <group position={[0.34, 1.32, -0.1]} rotation={[-Math.PI / 2.3, 0, 0]}>
        <mesh position={[0, -0.25, 0]} material={suit}><capsuleGeometry args={[0.08, 0.45, 4, 8]} /></mesh>
        <mesh position={[0, -0.58, 0]} material={accent}><cylinderGeometry args={[0.07, 0.09, 0.22, 10]} /></mesh>
      </group>
    </group>
  );
});

// Where the beam leaves the chrono-device, relative to the avatar (before yaw rotation)
export const MUZZLE = new THREE.Vector3(0.34, 1.34, -0.72);
