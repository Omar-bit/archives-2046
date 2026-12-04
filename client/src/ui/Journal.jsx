// The era journal: every cultural discovery you made (culture, figures, innovations, mindset),
// kept between games. Plus the card that opens when you inspect a discovery in the street.
import { EXPEDITIONS } from "@shared/expeditions.js";
import { ERA_CULTURE, KINDS, CULTURE_TOTAL } from "../game/eraCulture.js";
import { useStore } from "../state/store.js";
import { useDialog } from "./useDialog.js";
import { DISCOVERY_FOOTAGE, ERA_REELS, mediaUrl } from "../game/footage.js";
import { playReel } from "./Footage.jsx";
import { LettersList } from "./Letter.jsx";
import { foundLetters, LETTER_TOTAL, musicBox } from "../game/letters.js";

export function DiscoveryCard() {
  const d = useStore((s) => s.discovery);
  const close = () => useStore.setState({ discovery: null });
  const ref = useDialog(!!d, (ev) => { if (ev.key === "Escape" || ev.key === "Enter") close(); });
  if (!d) return null;
  const item = ERA_CULTURE[d.era].discoveries.find((x) => x.id === d.id), k = KINDS[item.kind], era = EXPEDITIONS[d.era];
  return <div className="encounter-backdrop">
    <section ref={ref} className="discovery-card" role="dialog" aria-modal="true" aria-labelledby="disc-title" style={{ "--k": k.color }}>
      {DISCOVERY_FOOTAGE[`${d.era}:${d.id}`] && (() => {
        const shots = DISCOVERY_FOOTAGE[`${d.era}:${d.id}`], first = shots.find((x) => x.type === "image") || shots[0];
        return <div className="disc-media">
          {first.type === "image" && <img src={mediaUrl(first.file, 900)} alt={first.caption} onError={(ev) => { ev.currentTarget.parentElement.style.display = "none"; }} />}
          <button className="mission-primary disc-play" onClick={() => { close(); playReel(`${era.year}  |  ${item.title.toUpperCase()}`, shots); }}>
            Voir les archives {shots.some((x) => x.type === "video") ? "(film)" : "(photos)"}
          </button>
          <span className="disc-credit">{first.credit}  |  {first.license}</span>
        </div>;
      })()}
      <div className="disc-kicker">{era.year}  |  {k.label}</div>
      <h2 id="disc-title">{item.title}</h2>
      <p>{item.text}</p>
      <div className="disc-foot"><span>Ajouté au carnet d'époque (touche J)</span><button className="mission-primary" onClick={close}>Continuer</button></div>
    </section>
  </div>;
}

export function Journal() {
  const open = useStore((s) => s.showJournal);
  const seen = useStore((s) => s.career.culture || []);
  const close = () => useStore.setState({ showJournal: false });
  const ref = useDialog(open, (ev) => { if (ev.key === "Escape") close(); });
  if (!open) return null;
  return <div className="encounter-backdrop">
    <section ref={ref} className="journal" role="dialog" aria-modal="true" aria-labelledby="journal-title">
      <div className="journal-head"><h2 id="journal-title">Carnet d'époque</h2><span>{seen.length} / {CULTURE_TOTAL} découvertes</span><button onClick={close} aria-label="Fermer le carnet">Fermer</button></div>
      <article className="journal-letters">
        <h3>Les lettres de Lina  |  {foundLetters().length} / {LETTER_TOTAL}</h3>
        <p className="journal-zeit">Une petite fille née à Tunis le soir de la finale de 2006 a caché des lettres pour le futur. Vivez les grands moments pour les retrouver.</p>
        <LettersList onOpen={(l) => { close(); useStore.setState({ letter: l }); musicBox(); }} />
      </article>
      <div className="journal-eras">
        {ERA_CULTURE.map((c, e) => <article key={e} style={{ "--era": EXPEDITIONS[e].color }}>
          <h3>{EXPEDITIONS[e].year}  |  {EXPEDITIONS[e].title}</h3>
          <p className="journal-zeit">{c.zeitgeist}</p>
          <button onClick={() => { close(); playReel(ERA_REELS[e].title, ERA_REELS[e].shots); }}>Voir les archives filmées</button>
          <ul>{c.discoveries.map((d) => {
            const got = seen.includes(`${e}:${d.id}`), k = KINDS[d.kind];
            return <li key={d.id} className={got ? "got" : ""} style={{ "--k": k.color }}>
              <span className="tag">{k.label}</span>
              {got ? <button className="linklike" onClick={() => useStore.setState({ showJournal: false, discovery: { era: e, id: d.id } })}>{d.title}</button> : <span className="locked">À découvrir dans l'époque</span>}
            </li>;
          })}</ul>
        </article>)}
      </div>
    </section>
  </div>;
}
