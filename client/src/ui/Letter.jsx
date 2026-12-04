// Lina's letters (handwritten-style card) and the closing credits after the last one.
import { useEffect, useState } from "react";
import { useStore } from "../state/store.js";
import { useDialog } from "./useDialog.js";
import { LETTERS, LETTER_TOTAL, foundLetters, musicBox } from "../game/letters.js";
import { EXPEDITIONS } from "@shared/expeditions.js";
import { ENDINGS } from "@shared/museum.js";
import { combat } from "../world/combat.js";

export function LetterCard() {
  const l = useStore((s) => s.letter);
  const close = () => {
    const last = l?.id === "last";
    useStore.setState({ letter: null });
    if (last) useStore.setState({ credits: true });
  };
  const ref = useDialog(!!l, (e) => { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); close(); } });
  if (!l) return null;
  return <div className="encounter-backdrop letter-backdrop">
    <section ref={ref} className="letter-card" role="dialog" aria-modal="true" aria-labelledby="letter-title">
      <div className="letter-kicker">LETTRE {l.id === "last" ? "FINALE" : `${l.n} / ${LETTER_TOTAL}`}  |  {l.trigger}</div>
      <h2 id="letter-title">{l.place}, {l.year}</h2>
      <p className="letter-age">Lina, {l.age}</p>
      {l.body.map((p, i) => <p key={i} className="letter-p" style={{ animationDelay: `${0.3 + i * 0.9}s` }}>{p}</p>)}
      <p className="letter-sign">Lina</p>
      <div className="letter-foot"><span>Lettres retrouvées : {foundLetters().length} / {LETTER_TOTAL}  |  carnet (J)</span>
        <button className="mission-primary" onClick={close}>{l.id === "last" ? "Voir le générique" : "Garder la lettre"}</button></div>
    </section>
  </div>;
}

// Rolling credits: what YOU did, then the people (fictional) you helped, then a dedication.
export function Credits() {
  const on = useStore((s) => s.credits);
  const game = useStore((s) => s.game), name = useStore((s) => s.name) || "Nuitudiant", run = useStore((s) => s.run);
  const reduced = useStore((s) => s.settings.reducedMotion);
  const [, setT] = useState(0);
  const done = () => useStore.setState({ credits: false, endingOpen: true });
  const ref = useDialog(on, (e) => { if (e.key === "Escape" || e.key === "Enter" || e.key === " ") { e.preventDefault(); done(); } });
  useEffect(() => {
    if (!on) return;
    musicBox(true);
    const a = setTimeout(() => musicBox(true), 9000), b = setTimeout(done, reduced ? 60000 : 42000);
    const c = setInterval(() => setT((n) => n + 1), 1000);
    return () => { clearTimeout(a); clearTimeout(b); clearInterval(c); };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on) return null;
  const ending = ENDINGS[game.ending];
  const helped = EXPEDITIONS.flatMap((e, i) => (game.expeditions?.[i]?.completed ? e.npcs.map((n) => `${n.name}, ${e.year}`) : []));
  return <div className="credits" ref={ref} role="dialog" aria-modal="true" aria-label="Générique de fin" onClick={done}>
    <div className={`credits-roll ${reduced ? "still" : ""}`}>
      <p className="c-kicker">LES ARCHIVES DE 2046</p>
      <h2>{ending?.title || "Fin"}</h2>
      <p className="c-sub">{ending?.summary}</p>
      <h3>La mémoire a été rallumée par</h3>
      <p className="c-name">{name}</p>
      <h3>Votre traversée</h3>
      <p>{game.choices.length} choix pour l'avenir  |  {game.scores.rescued} archives sauvées</p>
      <p>{foundLetters().length} lettres de Lina retrouvées sur {LETTER_TOTAL}</p>
      <p>{combat.kills} drones d'ORACLE neutralisés  |  {run.score.toLocaleString("fr-FR")} points</p>
      {helped.length > 0 && <><h3>Les personnes que vous avez aidées</h3>{helped.map((h) => <p key={h}>{h}</p>)}</>}
      <h3>Et sur la plage de Sidi Bou Saïd</h3>
      <p>Amine, Coach Sana, Am Hédi, et un chat orange</p>
      <h3>Une lettre de</h3>
      <p className="c-name">Lina Haddad, 2006 - 2046</p>
      <p className="c-small">Lina, sa famille et les habitants rencontrés sont des personnages de fiction. Les événements de 2006 à 2026 sont réels.</p>
      <h3>Dédié</h3>
      <p>Aux soignantes et soignants de 2020,</p>
      <p>aux chercheuses et chercheurs qui doutent pour vérifier,</p>
      <p>aux bibliothécaires, aux sauveteurs en mer,</p>
      <p>et à toutes les grands-mères qui envoient vingt cœurs par jour.</p>
      <p className="c-end">Le futur n'est pas écrit. Il est archivé par ceux qui s'en souviennent.</p>
    </div>
    <button className="credits-skip" onClick={done}>Passer <kbd>Échap</kbd></button>
  </div>;
}

// For the journal: the letters found so far, in the order of Lina's life.
export function LettersList({ onOpen }) {
  const found = foundLetters();
  return <ul className="letters-list">{LETTERS.map((l, i) => <li key={l.id}>
    {found.includes(l.id)
      ? <button onClick={() => onOpen({ ...l, n: i + 1 })}><b>{l.year}</b>  {l.place}  <span>({l.age})</span></button>
      : <span className="locked">{l.year}  |  lettre cachée : {l.trigger}</span>}
  </li>)}</ul>;
}
