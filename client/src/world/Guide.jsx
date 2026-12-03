// The guide orb — friendly and cyan… until 2033, when it reveals itself as ORACLE.
import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "../state/store.js";
import { ENDINGS } from "@shared/museum.js";

const tmp = new THREE.Vector3();
const MOOD = {
  warm: { color: "#22d3ee", pulse: 8 },
  uneasy: { color: "#fbbf24", pulse: 11 },
  cold: { color: "#93c5fd", pulse: 5 },
  hostile: { color: "#ef4444", pulse: 16 }
};

export default function Guide() {
  const orb = useRef(), mat = useRef(), light = useRef();
  const { camera } = useThree();
  useFrame(({ clock }, dt) => {
    const { game, caption, settings, guideMood } = useStore.getState();
    const evil = game.phase !== "PAST";
    const t = clock.elapsedTime;
    // hover in front-left of the player
    tmp.set(-1.5, 0.45 + (settings.reducedMotion ? 0 : Math.sin(t * 2) * 0.08), -2.2).applyEuler(new THREE.Euler(0, camera.rotation.y, 0)).add(camera.position);
    orb.current.position.lerp(tmp, Math.min(1, dt * 2.5));
    // mood drives colour and pulse speed: warm (calm cyan) → hostile (fast red)
    const mood = MOOD[guideMood] || MOOD.warm;
    const talking = caption ? 1 + Math.abs(Math.sin(t * mood.pulse)) * 0.6 : 1;
    const c = game.ending ? ENDINGS[game.ending].color : mood.color;
    mat.current.color.set(c); mat.current.emissive.set(c);
    mat.current.emissiveIntensity = 0.9 * talking;
    light.current.color.set(c);
    orb.current.scale.setScalar(evil && !game.ending ? 0.13 + Math.sin(t * 6) * 0.01 : 0.1);
  });
  return (
    <group ref={orb}>
      <mesh>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial ref={mat} toneMapped={false} flatShading />
      </mesh>
      <pointLight ref={light} intensity={2} distance={3} />
    </group>
  );
}
