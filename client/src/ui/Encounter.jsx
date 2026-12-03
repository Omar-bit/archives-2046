import { useEffect, useState } from "react";
import { EXPEDITIONS } from "@shared/expeditions.js";
import { dispatch } from "../net/net.js";
import { useStore } from "../state/store.js";
import { useDialog } from "./useDialog.js";

export default function Encounter() {
  const encounter = useStore((s) => s.encounter);
  if (!encounter) return null;
  return <EncounterBody key={`${encounter.era}:${encounter.npc}:${encounter.taskId}`} encounter={encounter} />;
}

function EncounterBody({ encounter: e }) {
  const def = EXPEDITIONS[e.era];
  const progress = useStore((s) => s.game.expeditions[e.era]);
  const feedback = useStore((s) => s.toast);
  const task = def.tasks.find((t) => t.id === e.taskId);
  const npc = def.npcs[e.npc ?? 0];
  const [question, setQuestion] = useState(false);
  const [value, setValue] = useState(0);
  const [sequence, setSequence] = useState([]);
  const [voice, setVoice] = useState(false);
  const close = () => useStore.setState({ encounter: null });
  const ref = useDialog(true, (ev) => { if (ev.key === "Escape") close(); });
  const done = task && progress.tasks.includes(task.id);
  const ready = progress.tasks.length === def.tasks.length;
  const line = question ? npc.answer : e.npc === 0 && progress.completed ? npc.finish : e.npc === 0 && progress.started ? npc.accept : npc.greeting;
  // Optional local speech: no remote service, and subtitles always remain visible.
  useEffect(() => {
    if (!voice || !window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.lang = "fr-FR";
    utterance.rate = e.era === 3 ? 0.88 : e.era === 0 ? 0.96 : 1;
    utterance.pitch = e.era === 1 ? 1.08 : 0.95;
    window.speechSynthesis.speak(utterance);
    return () => window.speechSynthesis.cancel();
  }, [voice, line, e.era]);
  const send = (data) => dispatch({ type: "expedition:interact", era: e.era, ...data });
  return <div className="encounter-backdrop">
    <section ref={ref} className={`encounter-card ${task ? "station-card" : "dialogue-card"}`} role="dialog" aria-modal="true" aria-labelledby="encounter-title" style={{ "--era-color": def.color }}>
      <div className="encounter-eyebrow"><span>{def.year} / {task ? "OPÉRATION SUR LE TERRAIN" : "RENCONTRE"}</span><button onClick={close} aria-label="Fermer la conversation">✕</button></div>
      <h2 id="encounter-title">{task ? task.title : npc.name}</h2>
      <p className="encounter-role">{task ? def.location : npc.role}</p>
      {task ? <>
        <p className="encounter-line">{done ? task.success : task.clue}</p>
        {!progress.started ? <p className="mission-notice">Rencontrez d'abord {def.npcs[0].name} à l'entrée du site.</p>
          : !done && def.tasks[progress.tasks.length]?.id !== task.id ? <p className="mission-notice">Prochaine étape : {def.tasks[progress.tasks.length]?.title}.</p>
          : done ? <div className="mission-success">✓ OPÉRATION VALIDÉE · votre progression est conservée</div>
          : <>
            {task.mode === "tune" && <div className="tuning-controls"><label htmlFor="station-dial">{task.unit.toUpperCase()} <strong>{value}</strong></label><input id="station-dial" type="range" min="0" max="9" step="1" value={value} onChange={(ev) => setValue(Number(ev.target.value))} /><div className="dial-ticks">0 · 1 · 2 · 3 · 4 · 5 · 6 · 7 · 8 · 9</div><button className="mission-primary" onClick={() => send({ kind: "task", taskId: task.id, value })}>Valider le réglage</button></div>}
            {task.mode === "sequence" && <><div className="sequence-slots" aria-live="polite">{[0, 1, 2].map((n) => <span key={n}>{sequence[n] == null ? `${n + 1} —` : task.symbols[sequence[n]]}</span>)}</div><div className="encounter-options">{task.symbols.map((symbol, i) => <button key={symbol} disabled={sequence.length === 3} onClick={() => setSequence([...sequence, i])}>{symbol}</button>)}</div><div className="encounter-options"><button onClick={() => setSequence([])}>Effacer la séquence</button><button className="mission-primary" disabled={sequence.length !== 3} onClick={() => send({ kind: "task", taskId: task.id, value: sequence })}>Exécuter</button></div></>}
            {task.mode === "choice" && <div className="dialogue-choices">{task.options.map((option, i) => <button key={option} onClick={() => send({ kind: "task", taskId: task.id, value: i })}><span>0{i + 1}</span>{option}</button>)}</div>}
          </>}
      </> : <>
        <blockquote className="encounter-line">« {line} »</blockquote>
        <div className="dialogue-choices">
          <button onClick={() => setQuestion(!question)}><span>?</span>{question ? "Revenons à la mission." : npc.question}</button>
          {e.npc === 0 && !progress.started && <>
            <button onClick={() => { send({ kind: "accept", approach: "listen" }); setQuestion(false); }}><span>01</span>Expliquez-moi. Je veux vous aider.</button>
            <button onClick={() => { send({ kind: "accept", approach: "direct" }); setQuestion(false); }}><span>02</span>Allons-y. Dites-moi où commencer.</button>
          </>}
          {e.npc === 0 && progress.started && !progress.completed && ready && <button className="mission-primary" onClick={() => { send({ kind: "finish" }); setQuestion(false); }}><span>✓</span>Les trois opérations sont terminées. Voici le rapport.</button>}
          {e.npc === 0 && progress.started && !progress.completed && !ready && <p className="mission-notice">{progress.rapport ? "Votre écoute a gagné sa confiance. " : ""}Prochain objectif : {def.tasks[progress.tasks.length]?.title}.</p>}
          <button onClick={close}><span>↗</span>{progress.completed ? "Merci. Je vais rejoindre les archives." : "À tout à l'heure."}</button>
        </div>
        {window.speechSynthesis && <button className="voice-toggle" aria-pressed={voice} onClick={() => setVoice(!voice)}>{voice ? "Couper la lecture vocale" : "Écouter le dialogue"}</button>}
      </>}
      {feedback && <p className="mission-notice" role="status">{feedback}</p>}
      <footer>{task ? "Les erreurs sont réversibles. Aucun objectif terminé n'est perdu." : "Personnage fictif · dialogue écrit pour cette reconstitution"}<span>ÉCHAP · FERMER</span></footer>
    </section>
  </div>;
}
