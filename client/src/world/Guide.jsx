// The guide orb — friendly and cyan… until 2033, when it reveals itself as ORACLE.
import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "../state/store.js";
import { ENDINGS } from "@shared/museum.js";

const tmp = new THREE.Vector3();

export default function Guide() {
  const orb = useRef(), mat = useRef(), light = useRef();
  const { camera } = useThree();
  useFrame(({ clock }, dt) => {
    const { game, caption, settings } = useStore.getState();
    const evil = game.phase !== "PAST";
    const t = clock.elapsedTime;
    // hover in front-left of the player
    tmp.set(-1.2, 0.35 + (settings.reducedMotion ? 0 : Math.sin(t * 2) * 0.08), -2.6).applyEuler(new THREE.Euler(0, camera.rotation.y, 0)).add(camera.position);
    orb.current.position.lerp(tmp, Math.min(1, dt * 2.5));
    const talking = caption ? 1 + Math.abs(Math.sin(t * 14)) * 0.6 : 1;
    const c = game.ending ? ENDINGS[game.ending].color : evil ? "#ef4444" : "#22d3ee";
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
