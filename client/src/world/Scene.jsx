import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { AdaptiveDpr } from "@react-three/drei";
import Museum from "./Museum.jsx";
import Player from "./Player.jsx";
import RemotePlayers from "./RemotePlayers.jsx";
import Guide from "./Guide.jsx";
import Effects from "./Effects.jsx";
import { useStore } from "../state/store.js";

function AlertLight() {
  const alert = useStore((s) => s.alert);
  return <ambientLight color="#ef4444" intensity={alert * 1.2} />;
}

export default function Scene() {
  return (
    <Canvas
      camera={{ fov: 70, near: 0.05, far: 140, position: [0, 1.6, -3] }}
      dpr={[1, 1.75]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      aria-label="Musée en 3D — utilisez la visite accessible pour une version texte"
    >
      <color attach="background" args={["#05070d"]} />
      <fog attach="fog" args={["#05070d", 18, 48]} />
      <hemisphereLight args={["#cbd5e1", "#1e293b", 1.1]} />
      <AlertLight />
      <Suspense fallback={null}>
        <Museum />
        <RemotePlayers />
        <Guide />
      </Suspense>
      <Player />
      <Effects />
      <AdaptiveDpr pixelated />
    </Canvas>
  );
}
