import { useEffect, useState } from "react";
import { EXPEDITIONS, expeditionPoint } from "@shared/expeditions.js";
import { playerPos } from "../world/targets.js";
import { useStore } from "../state/store.js";

export default function ExpeditionHUD() {
  const era = useStore((s) => s.expedition);
  const game = useStore((s) => s.game);
  const [, tick] = useState(0);
  const [journal, setJournal] = useState(false);
  useEffect(() => { const id = setInterval(() => tick((t) => t + 1), 300); return () => clearInterval(id); }, []);
  const i = era ?? useStore.getState().currentRoom;
  const def = EXPEDITIONS[i];
  const ui = useStore.getState();
  if (!def || ui.photo || ui.npcChat || ui.escale || ui.showTravel || ui.showHowTo || (ui.howToAuto !== false && !localStorage.getItem("a2046:howto:v1"))) return null;
  const p = game.expeditions[i];
  const next = !p.started ? { title: `Rencontrer ${def.npcs[0].name}`, pos: def.npcs[0].pos }
    : p.completed ? { title: "Rejoindre le portail des archives", pos: [0, 29] }
    : def.tasks.find((t) => !p.tasks.includes(t.id)) || { title: `Faire le compte rendu à ${def.npcs[0].name}`, pos: def.npcs[0].pos };
  const [x, z] = expeditionPoint(i, next.pos);
  const distance = Math.round(Math.hypot(playerPos.x - x, playerPos.z - z));
  return <div className="expedition-overlay" style={{ "--era-color": def.color }}>
    {era != null && <div className="chapter-heading"><span>CHAPITRE 0{i + 1} / {def.year}</span><h1>{def.title}</h1><p>{def.location}</p></div>}
    <aside className="mission-tracker">
      <div className="mission-tracker-label">{p.completed ? "ÉPOQUE VÉCUE" : "MISSION PRINCIPALE"}<span>{p.tasks.length} / 3</span></div>
      <strong>{era == null ? p.completed ? "Noyau de mémoire disponible après l'énigme" : "Traversez le portail pour vivre cette époque" : next.title}</strong>
      {era != null && <small>◈ {distance} m · {distance < 4 ? "Approchez et appuyez sur E" : "Suivez le repère dans la scène"}</small>}
      <div className="mission-segments">{def.tasks.map((t) => <span key={t.id} className={p.tasks.includes(t.id) ? "done" : ""} />)}</div>
      <button onClick={() => setJournal(!journal)} aria-expanded={journal}>{journal ? "Fermer le carnet" : "Ouvrir le carnet de mission"}</button>
      {journal && <div className="mission-journal"><p>{def.intro}</p><ol>{def.tasks.map((t) => <li key={t.id}>{p.tasks.includes(t.id) ? "✓ " : "○ "}{t.title}</li>)}</ol><p className="mission-source">{def.tag}</p><p>Victoire Alliance : vivre les quatre époques, restaurer les quatre noyaux, conserver confiance ≥ 2 et chaos ≤ 1.</p></div>}
    </aside>
    {era != null && <div className="expedition-controls">ZQSD / WASD · EXPLORER <span>MAJ · COURIR</span> E · INTERAGIR</div>}
  </div>;
}
