import { lazy, Suspense } from "react";
import { useStore } from "./state/store.js";
import Lobby from "./ui/Lobby.jsx";
import AccessibleVisit from "./ui/AccessibleVisit.jsx";
import HUD from "./ui/HUD.jsx";
import Plaque from "./ui/Plaque.jsx";
import ChoiceModal from "./ui/ChoiceModal.jsx";
import EndingPanel from "./ui/EndingPanel.jsx";
import PuzzlePanel from "./ui/PuzzlePanel.jsx";
import DevicePage from "./ui/DevicePage.jsx";
import Encounter from "./ui/Encounter.jsx";
import ExpeditionHUD from "./ui/ExpeditionHUD.jsx";
import Soundscape from "./world/Soundscape.jsx";
import { DiscoveryCard, Journal } from "./ui/Journal.jsx";
import Footage from "./ui/Footage.jsx";
import NpcChat from "./ui/NpcChat.jsx";
import { LetterCard, Credits } from "./ui/Letter.jsx";
import WorldMenu, { RouteSync } from "./ui/WorldMenu.jsx";

const IS_DEVICE = window.location.pathname.startsWith("/device");

const Scene = lazy(() => import("./world/Scene.jsx")); // keep the 3D bundle out of the lobby/visit

export default function App() {
  const screen = useStore((s) => s.screen);
  const reduced = useStore((s) => s.settings.reducedMotion);
  const bigText = useStore((s) => s.settings.bigText);
  const inWorld = useStore((s) => !!s.escale || s.expedition != null);
  if (IS_DEVICE) return <DevicePage />;
  return (
    <div className={`${reduced ? "reduced-motion" : ""} ${bigText ? "big-text" : ""}`}>
      {screen === "lobby" && <Lobby />}
      {screen === "visit" && <AccessibleVisit />}
      {screen === "game" && <RouteSync />}
      {screen === "game" && !inWorld && <WorldMenu />}
      {screen === "game" && inWorld && (
        <div className="game">
          <Suspense fallback={<div className="loading">Chargement des souvenirs…</div>}><Scene /></Suspense>
          <HUD />
          <Plaque />
          <ChoiceModal />
          <EndingPanel />
          <PuzzlePanel />
          <ExpeditionHUD />
          <Encounter />
          <DiscoveryCard />
          <Journal />
          <NpcChat />
          <LetterCard />
          <Credits />
          <Footage />
          <Soundscape />
        </div>
      )}
    </div>
  );
}
