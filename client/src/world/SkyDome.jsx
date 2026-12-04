// A physically based sky that actually renders: drei's <Sky> is a box centred on the world
// origin, but our worlds sit hundreds of metres away and the camera's far plane is short, so the
// box was clipped and only the flat background colour showed. This one rides with the camera and
// fits inside the far plane, and ignores fog (the sky *is* the horizon colour).
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Sky } from "@react-three/drei";

export default function SkyDome(props) {
  const g = useRef();
  useFrame(({ camera }) => g.current?.position.copy(camera.position));
  return <group ref={g}><Sky {...props} distance={200} /></group>;
}
