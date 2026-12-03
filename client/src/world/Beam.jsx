// The chrono-beam: a short-lived glowing line from the device to the impact, plus an impact flash.
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { beamFx } from "./targets.js";

const A = new THREE.Vector3(), B = new THREE.Vector3(), MID = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const LIFE = 0.22;

export default function Beam() {
  const beam = useRef(), flash = useRef(), beamMat = useRef(), flashMat = useRef();
  useFrame((_, dt) => {
    if (!beam.current) return;
    if (!beamFx.active) { beam.current.visible = flash.current.visible = false; return; }
    beamFx.age += dt;
    const k = 1 - beamFx.age / LIFE;
    if (k <= 0) { beamFx.active = false; return; }
    A.fromArray(beamFx.from); B.fromArray(beamFx.to);
    const len = A.distanceTo(B);
    MID.addVectors(A, B).multiplyScalar(0.5);
    beam.current.visible = flash.current.visible = true;
    beam.current.position.copy(MID);
    beam.current.quaternion.setFromUnitVectors(UP, B.clone().sub(A).normalize());
    beam.current.scale.set(k, len, k);
    beamMat.current.opacity = k;
    flash.current.position.copy(B);
    flash.current.scale.setScalar((beamFx.hit ? 0.5 : 0.25) * (1.4 - k));
    flashMat.current.opacity = k;
  });
  return (
    <>
      <mesh ref={beam} visible={false}>
        <cylinderGeometry args={[0.035, 0.035, 1, 6, 1, true]} />
        <meshBasicMaterial ref={beamMat} color="#67e8f9" transparent toneMapped={false} />
      </mesh>
      <mesh ref={flash} visible={false}>
        <icosahedronGeometry args={[1, 1]} />
        <meshBasicMaterial ref={flashMat} color="#a5f3fc" transparent toneMapped={false} />
      </mesh>
    </>
  );
}
