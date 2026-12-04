import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { AdaptiveDpr, Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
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
import Tunisia from "./Tunisia.jsx";
import Stadium from "./Stadium.jsx";
import Moon from "./Moon.jsx";
import Timeline from "./Timeline.jsx";
import Concert from "./Concert.jsx";
import Finale from "./Finale.jsx";
import EraActivities from "./EraActivities.jsx";
import { EXPEDITIONS } from "@shared/expeditions.js";
import Sentinels from "./Sentinels.jsx";
import Particles from "./Particles.jsx";

function AlertLight() {
  const alert = useStore((s) => s.alert);
  return <ambientLight color="#ef4444" intensity={alert * 1.2} />;
}

export default function Scene() {
  const era0 = useStore((s) => s.expedition);
  const escale = useStore((s) => s.escale);
  const era = escale ? -1 : era0;
  const high = useStore((s) => s.settings.quality !== "low");
  const sky = era == null ? "#05070d" : era < 0 ? (escale === "berlin" ? "#0f1a33" : escale === "moon" ? "#000000" : escale === "timeline" ? "#060914" : escale === "concert" ? "#05030a" : escale === "finale" ? "#0a0204" : "#bfe3f7") : EXPEDITIONS[era].sky;
  return (
    <Canvas
      shadows="soft"
      camera={{ fov: 70, near: 0.05, far: 220, position: [0, 2.2, -1] }}
      dpr={[0.75, high ? 1.5 : 1]}
      gl={{ antialias: false, powerPreference: "high-performance", toneMapping: THREE.NoToneMapping }}
      aria-label="Musée en 3D — utilisez la visite accessible pour une version texte"
    >
      <color attach="background" args={[sky]} />
      <fog attach="fog" args={[sky, era == null ? 22 : era < 0 ? 90 : 55, era == null ? 60 : era < 0 ? 158 : 115]} />
      <hemisphereLight args={["#cbd5e1", "#1e293b", era == null ? 0.7 : 0.5]} />
      {/* image-based lighting (procedural, no download): reflections on metal, glass, polished stone */}
      <Environment resolution={256} frames={1} environmentIntensity={era == null ? 0.45 : 0.9}>
        <Lightformer form="rect" intensity={era == null ? 2 : 4} color={era == null ? "#93c5fd" : "#fff4dc"} scale={[20, 6, 1]} position={[0, 8, 0]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={1.2} color="#e2e8f0" scale={[10, 3, 1]} position={[-10, 3, 0]} rotation-y={Math.PI / 2} />
        <Lightformer form="rect" intensity={1.2} color={era == null ? "#a78bfa" : "#fde68a"} scale={[10, 3, 1]} position={[10, 3, 0]} rotation-y={-Math.PI / 2} />
        <Lightformer form="ring" intensity={2} color="#22d3ee" scale={4} position={[0, 4, -12]} />
      </Environment>
      <AlertLight />
      <Suspense fallback={null}>
        {era == null ? <><Atrium /><Museum /><Props /><Puzzles /><EraPortals /><Guide /></> : era < 0 ? (escale === "berlin" ? <Stadium /> : escale === "moon" ? <Moon /> : escale === "timeline" ? <Timeline /> : escale === "concert" ? <Concert /> : escale === "finale" ? <Finale /> : <Tunisia />) : <><Expedition era={era} /><EraActivities era={era} /></>}
        <Echoes />
        <Beam />
        <Sentinels />
        <Particles />
        <RemotePlayers />
      </Suspense>
      <Player />
      <Effects />
      <AdaptiveDpr pixelated />
      {/* a weak GPU drops to the light mode by itself (once), so the game stays playable */}
      <PerformanceMonitor flipflops={1} onDecline={() => {
        const st = useStore.getState();
        if (st.settings.quality !== "low" && !st.settings.qualityLocked) {
          useStore.setState({ settings: { ...st.settings, quality: "low" } });
          st.showToast("Graphismes allégés automatiquement pour garder le jeu fluide.");
        }
      }} />
    </Canvas>
  );
}
