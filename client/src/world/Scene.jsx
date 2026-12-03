import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { AdaptiveDpr } from "@react-three/drei";
import Museum from "./Museum.jsx";
import Player from "./Player.jsx";
import RemotePlayers from "./RemotePlayers.jsx";
import Guide from "./Guide.jsx";
import Effects from "./Effects.jsx";
import Props from "./Props.jsx";
import Beam from "./Beam.jsx";
import Puzzles from "./Puzzles.jsx";
import Atrium from "./Atrium.jsx";
import Echoes from "./Echoes.jsx";
import { useStore } from "../state/store.js";
import Expedition, { EraPortals } from "./Expedition.jsx";
import { EXPEDITIONS } from "@shared/expeditions.js";

function AlertLight() {
  const alert = useStore((s) => s.alert);
  return <ambientLight color="#ef4444" intensity={alert * 1.2} />;
}

export default function Scene() {
  const era = useStore((s) => s.expedition);
  const sky = era == null ? "#05070d" : EXPEDITIONS[era].sky;
  return (
    <Canvas
      shadows
      camera={{ fov: 70, near: 0.05, far: 160, position: [0, 2.2, -1] }}
      dpr={[1, 1.75]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      aria-label="Musée en 3D — utilisez la visite accessible pour une version texte"
    >
      <color attach="background" args={[sky]} />
      <fog attach="fog" args={[sky, era == null ? 22 : 55, era == null ? 60 : 115]} />
      <hemisphereLight args={["#cbd5e1", "#1e293b", 1.1]} />
      <AlertLight />
      <Suspense fallback={null}>
        {era == null ? <><Atrium /><Museum /><Props /><Puzzles /><EraPortals /><Guide /></> : <Expedition era={era} />}
        <Echoes />
        <Beam />
        <RemotePlayers />
      </Suspense>
      <Player />
      <Effects />
      <AdaptiveDpr pixelated />
    </Canvas>
  );
}
