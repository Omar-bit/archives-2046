import { useEffect, useRef, useState } from "react";
import { sfx } from "../audio/sfx.js";
import { EXPEDITIONS } from "@shared/expeditions.js";
import { dispatch } from "../net/net.js";
import { useStore } from "../state/store.js";
import { useDialog } from "./useDialog.js";
import { openNpcChat } from "./npcChatOpen.js";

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
            {task.mode === "tune" && <TuneGauge task={task} onLock={(value) => send({ kind: "task", taskId: task.id, value })} />}
            {task.mode === "sequence" && <><div className="sequence-slots" aria-live="polite">{[0, 1, 2].map((n) => <span key={n}>{sequence[n] == null ? `${n + 1} —` : task.symbols[sequence[n]]}</span>)}</div><div className="encounter-options">{task.symbols.map((symbol, i) => <button key={symbol} disabled={sequence.length === 3} onClick={() => setSequence([...sequence, i])}>{symbol}</button>)}</div><div className="encounter-options"><button onClick={() => setSequence([])}>Effacer la séquence</button><button className="mission-primary" disabled={sequence.length !== 3} onClick={() => send({ kind: "task", taskId: task.id, value: sequence })}>Exécuter</button></div></>}
            {task.mode === "choice" && <div className="dialogue-choices">{task.options.map((option, i) => <button key={option} onClick={() => send({ kind: "task", taskId: task.id, value: i })}><span>0{i + 1}</span>{option}</button>)}</div>}
          </>}
      </> : <>
        <blockquote className="encounter-line">« {line} »</blockquote>
        <div className="dialogue-choices">
          <button onClick={() => setQuestion(!question)}><span>?</span>{question ? "Revenons à la mission." : npc.question}</button>
          <button className="ask-ai" onClick={() => openNpcChat({ name: npc.name, role: npc.role, year: def.year, hello: line, fallback: npc.answer, color: def.color })}><span>...</span>Parler librement avec {npc.name.replace(/^Dr /, "")} (IA)</button>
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
      <footer>{task ? "Les erreurs sont réversibles. Aucun objectif terminé n'est perdu." : "Personnage fictif · dialogue écrit pour cette reconstitution, conversation libre générée par IA"}<span>ÉCHAP · FERMER</span></footer>
    </section>
  </div>;
}

// Timing gauge: the needle sweeps 0 → 9 and back; lock it on the right setting (Espace / Entrée
// / bouton). It slows down after each miss and with reduced motion; after two misses a precise
// dial appears so nobody gets stuck.
function TuneGauge({ task, onLock }) {
  const reduced = useStore((s) => s.settings.reducedMotion);
  const [misses, setMisses] = useState(0);
  const [needle, setNeedle] = useState(0);
  const [dial, setDial] = useState(0);
  const [locked, setLocked] = useState(null);
  const val = useRef(0), last = useRef(-1);
  useEffect(() => {
    if (locked != null) return;
    let raf, t0 = performance.now();
    const style = useStore.getState().settings.playStyle;
    const speed = (reduced || style === "calm" ? 0.25 : style === "challenge" ? 0.8 : 0.55) / (1 + misses * 0.6); // sweeps per second
    const loop = (now) => {
      const ph = ((now - t0) / 1000) * speed % 2;
      const v = (ph < 1 ? ph : 2 - ph) * 9;
      val.current = v;
      const step = Math.round(v);
      if (step !== last.current) { last.current = step; sfx("tick", { vol: 0.25, pitch: 0.8 + step * 0.06 }); }
      setNeedle(v);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [reduced, misses, locked]);
  const lock = () => {
    if (locked != null) return;
    const v = Math.round(val.current);
    setLocked(v);
    sfx("lever");
    if (v !== task.target) setTimeout(() => { setMisses((m) => m + 1); setLocked(null); }, 900);
    onLock(v);
  };
  useEffect(() => {
    const k = (e) => { if (e.code === "Space" || e.code === "Enter") { if (e.target?.tagName === "BUTTON" || e.target?.tagName === "INPUT") return; e.preventDefault(); lock(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  const shown = locked ?? needle;
  const angle = -90 + (shown / 9) * 180;
  return (
    <div className="tuning-controls gauge">
      <svg viewBox="0 0 220 128" className="gauge-svg" aria-hidden>
        <path d="M20 115 A90 90 0 0 1 200 115" fill="none" stroke="rgba(148,163,184,.35)" strokeWidth="10" />
        {Array.from({ length: 10 }, (_, n) => {
          const a = Math.PI * (1 - n / 9), x = 110 + Math.cos(a) * 90, y = 115 - Math.sin(a) * 90;
          return <g key={n}><circle cx={x} cy={y} r={n === Math.round(shown) ? 7 : 4} fill={n === Math.round(shown) ? "var(--era-color)" : "#64748b"} />
            <text x={110 + Math.cos(a) * 70} y={115 - Math.sin(a) * 70 + 4} fill="#cbd5e1" fontSize="11" textAnchor="middle">{n}</text></g>;
        })}
        <line x1="110" y1="115" x2="110" y2="35" stroke={locked == null ? "#f8fafc" : locked === task.target ? "#4ade80" : "#f87171"} strokeWidth="4" strokeLinecap="round" transform={`rotate(${angle} 110 115)`} />
        <circle cx="110" cy="115" r="8" fill="var(--era-color)" />
      </svg>
      <div className="gauge-read" aria-live="polite">{task.unit.toUpperCase()} <strong>{Math.round(shown)}</strong>{locked != null && locked !== task.target && " : raté, l'aiguille ralentit"}</div>
      <button className="mission-primary" onClick={lock} disabled={locked != null}>Verrouiller (Espace)</button>
      {(misses >= 2 || useStore.getState().settings.playStyle === "calm" && misses >= 1) && <div className="gauge-fallback">
        <label htmlFor="station-dial">Réglage précis</label>
        <input id="station-dial" type="range" min="0" max="9" step="1" value={dial} onChange={(ev) => setDial(Number(ev.target.value))} />
        <button onClick={() => onLock(dial)}>Valider {dial}</button>
      </div>}
    </div>
  );
}
