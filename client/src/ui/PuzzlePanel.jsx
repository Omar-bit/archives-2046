// Accessible panel for each room puzzle (E on the core, the terminal or the keypad).
// Every puzzle can be read and played from here with the keyboard alone; the floor puzzles
// (plates, shards) still need walking, which the keyboard does too.
import { useEffect, useState } from "react";
import { MUSEUM } from "@shared/museum.js";
import { SYMBOLS, SHARD_COUNT } from "@shared/puzzles/index.js";
import { useStore } from "../state/store.js";
import { dispatch, serverTime } from "../net/net.js";
import { useDialog } from "./useDialog.js";

const TITLES = ["Frise chronologique", "Décodeur de signal", "Plaques de synchronisation", "Sauvetage des archives"];

export default function PuzzlePanel() {
  const panel = useStore((s) => s.puzzlePanel);
  const close = () => useStore.setState({ puzzlePanel: null });
  const ref = useDialog(panel != null, (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  if (panel == null) return null;
  const room = MUSEUM.rooms[panel.room];
  return (
    <div className="modal-backdrop">
      <section ref={ref} className="choice puzzle panel" role="dialog" aria-modal="true" aria-labelledby="pz-title" style={{ "--c": room.color }}>
        <p className="kicker">{room.era} · Énigme du noyau</p>
        <h2 id="pz-title">{TITLES[panel.room]}</h2>
        {panel.room === 0 && <Timeline />}
        {panel.room === 1 && <Decoder at={panel.at} />}
        {panel.room === 2 && <Plates />}
        {panel.room === 3 && <Rescue />}
        {panel.room > 0 && <Memories roomIndex={panel.room} />}
        <button className="close-btn" onClick={close}>Fermer (Échap)</button>
      </section>
    </div>
  );
}

const usePz = (i) => useStore((s) => s.game.rooms[i].puzzle);
const coopOf = (s) => s.mode === "online" && Object.keys(s.players).length > 1;

function Memories({ roomIndex }) {
  const revived = useStore((s) => s.game.revived);
  const exhibits = MUSEUM.rooms[roomIndex].exhibits;
  const count = exhibits.filter((e) => revived[e.id]).length;
  return <>
    <h3>Archives de cette époque · {count}/{Math.min(3, exhibits.length)}</h3>
    <p>Ravivez au moins trois souvenirs pour alimenter le noyau. Explorez les objets au chrono-rayon, ou utilisez ces commandes accessibles.</p>
    <ul className="options">
      {exhibits.map((e) => <li key={e.id}><button disabled={!!revived[e.id]}
        onClick={() => dispatch({ type: "memory:revive", exhibitId: e.id })}>
        <span className="label">{e.year} · {e.title}</span>
        <span className="mine">{revived[e.id] ? "Souvenir restauré" : "Raviver"}</span>
      </button></li>)}
    </ul>
  </>;
}

function Status({ children }) {
  return <p className="vote-status" role="status" aria-live="polite">{children}</p>;
}

function Timeline() {
  const pz = usePz(0);
  const { myId, players } = useStore();
  const coop = useStore(coopOf);
  const d = pz.data;
  if (!d) return <Status>Initialisation…</Status>;
  const exhibits = MUSEUM.rooms[0].exhibits;
  const mine = coop ? d.hands[myId] || [] : exhibits.map((e) => e.id);
  const holderName = (id) => {
    const p = Object.keys(d.hands).find((pid) => d.hands[pid].includes(id));
    return p === myId ? "vous" : players[p]?.name || "?";
  };
  return (
    <>
      <p className="context">
        Ravivez les cinq souvenirs de la salle dans l'ordre chronologique, du plus ancien au plus récent.
        Une erreur fait clignoter le souvenir en rouge.
        {coop && " Chaque joueur tient certaines cartes : seul son détenteur peut les raviver. Parlez-vous !"}
      </p>
      <Status>Frise : {d.placed.length} / {exhibits.length}{d.placed.length > 0 && ` (${d.placed.map((id) => exhibits.find((e) => e.id === id).year).join(", ")})`}</Status>
      <ul className="options">
        {exhibits.filter((e) => !d.placed.includes(e.id)).map((e) => (
          <li key={e.id}>
            <button disabled={!mine.includes(e.id) || pz.status !== "active"}
              onClick={() => dispatch({ type: "memory:revive", exhibitId: e.id })}>
              <span className="label">Raviver : {e.title} ({e.year})</span>
              {coop && <span className="mine">{mine.includes(e.id) ? "Votre carte" : `Tenue par ${holderName(e.id)}`}</span>}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Decoder({ at }) {
  const pz = usePz(1);
  const { myId, players } = useStore();
  const coop = useStore(coopOf);
  const d = pz.data;
  if (!d) return <Status>Initialisation…</Status>;
  const listener = d.viewer === myId || !coop;
  const canType = !(coop && d.viewer === myId);
  const showSeq = d.seq && at !== "keypad";
  const showKeys = at !== "terminal";
  return (
    <>
      <p className="context">
        Le terminal LIGO capte trois canaux de quatre symboles. Chaque canal validé est sauvegardé. Saisissez-la sur le clavier, à l'autre bout de la salle
        (tirez sur les touches ou utilisez ce panneau). Une erreur réinitialise la saisie.
        {coop && ` Seul ${d.viewer === myId ? "vous voyez" : `${players[d.viewer]?.name || "un coéquipier"} voit`} le signal, et seuls les autres peuvent taper.`}
      </p>
      {at === "core" && <p className="context">Rendez-vous au terminal (fond de la salle) puis au clavier (près de l'entrée), et appuyez sur E.</p>}
      {showSeq && (
        <Status>Signal : {d.seq.map((s, i) => `${i + 1}. ${SYMBOLS[s].name}`).join(" · ")}</Status>
      )}
      {at === "terminal" && !d.seq && <Status>Le signal est chiffré pour vous : écoutez votre coéquipier.</Status>}
      {at === "terminal" && listener && coop && <p className="context">Dictez cette séquence à vos coéquipiers.</p>}
      {showKeys && (
        <>
          <Status>Canal {d.round} / {d.rounds} · Saisie : {d.input.length} / 4</Status>
          <ul className="options keypad">
            {SYMBOLS.map((s, i) => (
              <li key={s.id}>
                <button disabled={!canType || pz.status !== "active"}
                  onClick={() => dispatch({ type: "puzzle:action", roomIndex: 1, action: "press", payload: { symbol: i } })}>
                  <span className="label">{s.name}</span>
                </button>
              </li>
            ))}
          </ul>
          {!canType && <p className="hint">Vous écoutez le signal : ce sont vos coéquipiers qui tapent.</p>}
        </>
      )}
    </>
  );
}

function useNow(active) {
  const [, setT] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setT((x) => x + 1), 250);
    return () => clearInterval(id);
  }, [active]);
  return serverTime();
}

function Plates() {
  const pz = usePz(2);
  const now = useNow(true);
  const coop = useStore(coopOf);
  const d = pz.data;
  if (!d) return <Status>Initialisation…</Status>;
  return (
    <>
      <p className="context">
        Les {d.n} plaques lumineuses au sol doivent être actives en même temps. Une plaque reste active {d.windowMs / 1000} secondes
        après qu'on a marché dessus.
        {coop ? " Placez-vous chacun sur une plaque." : " Courez (Maj) de l'une à l'autre."}
      </p>
      <ul className="choices-list">
        {d.activeUntil.map((t, i) => (
          <li key={i}>Plaque {i + 1} : {pz.status === "solved" || t > now ? `active${t > now ? ` (encore ${Math.ceil((t - now) / 1000)} s)` : ""}` : "inactive"}</li>
        ))}
      </ul>
    </>
  );
}

function Rescue() {
  const pz = usePz(3);
  const now = useNow(true);
  const d = pz.data;
  if (!d) return <Status>Initialisation…</Status>;
  const left = d.deadline ? Math.max(0, Math.ceil((d.deadline - now) / 1000)) : null;
  const count = d.collected.filter(Boolean).length;
  return (
    <>
      <p className="context">
        Six éclats de mémoire sont gardés par des drones d'ORACLE. Abattez un drone au chrono-rayon, puis marchez sur
        l'éclat libéré. Il en faut quatre. Si le temps s'écoule, la mémoire est sauvée quand même, mais le monde en garde la cicatrice.
      </p>
      <Status>
        Éclats : {count} / 4{left != null && pz.status === "active" && ` · ${left} s`}{pz.status === "solved" && " · noyau prêt"}
      </Status>
      <ul className="options">
        {Array.from({ length: SHARD_COUNT }, (_, i) => (
          <li key={i}>
            <button disabled={!d.drones[i] || pz.status !== "active"}
              onClick={() => dispatch({ type: "puzzle:action", roomIndex: 3, action: "droneHit", payload: { drone: i } })}>
              <span className="label">Éclat {i + 1}</span>
              <span className="mine">{d.collected[i] ? "sauvé" : d.drones[i] ? "Neutraliser le drone" : "libre : marchez dessus"}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
