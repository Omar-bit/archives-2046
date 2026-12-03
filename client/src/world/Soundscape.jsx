import { useEffect } from "react";
import { useStore } from "../state/store.js";
import { setAmbience, stopAmbience, unlockAudio } from "../audio/sfx.js";

// Ambience follows the place and the story: museum, 2033 collapse, rescue, 2046 hall, each era.
export default function Soundscape() {
  const enabled = useStore((s) => s.settings.sound !== false);
  const era = useStore((s) => s.expedition);
  const phase = useStore((s) => s.game.phase);
  const room = useStore((s) => s.currentRoom);
  useEffect(() => {
    if (!enabled) { stopAmbience(); return; }
    unlockAudio();
    const kind = era != null ? `era${era}` : room === 4 ? "hall" : phase === "COLLAPSE" ? "collapse" : phase === "RESCUE" && room === 3 ? "rescue" : "museum";
    // the context may still be locked: retry until the first gesture unlocks it
    setAmbience(kind);
    const id = setInterval(() => setAmbience(kind), 1500);
    return () => clearInterval(id);
  }, [enabled, era, phase, room]);
  useEffect(() => () => stopAmbience(), []);
  return null;
}
