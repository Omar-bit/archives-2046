// "Votre 2046" — the ending summary (PRD §7.4). Opens after the epilogue, or from the HUD.
import { BEATS, ENDINGS } from "@shared/museum.js";
import { useStore } from "../state/store.js";
import { dispatch } from "../net/net.js";
import { useDialog } from "./useDialog.js";

export default function EndingPanel() {
  const open = useStore((s) => s.endingOpen);
  const game = useStore((s) => s.game);
  const players = useStore((s) => s.players);
  const ending = game.ending && ENDINGS[game.ending];
  const close = () => useStore.setState({ endingOpen: false });
  const ref = useDialog(open && !!ending, (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  if (!open || !ending) return null;

  return (
    <div className="modal-backdrop">
      <section ref={ref} className="ending panel" role="dialog" aria-modal="true" aria-labelledby="ending-title" style={{ "--c": ending.color }}>
        <p className="kicker">Votre 2046</p>
        <h2 id="ending-title">{ending.title}</h2>
        <p className="summary">{ending.summary}</p>

        <h3>Vos choix</h3>
        <ol className="choices-list">
          {game.choices.map((c) => {
            const beat = BEATS[c.beatId];
            const opt = beat.options.find((o) => o.id === c.optionId);
            const who = players[c.by]?.name;
            return (
              <li key={c.beatId}>
                <span className="q">{beat.prompt}</span>
                <span className="a">{opt.label}{c.by === "timeout" ? " (temps écoulé)" : who && Object.keys(players).length > 1 ? ` (${who})` : ""}</span>
              </li>
            );
          })}
        </ol>

        <dl className="scores">
          <div><dt>Confiance</dt><dd>{game.scores.trust}</dd></div>
          <div><dt>Chaos</dt><dd>{game.scores.chaos}</dd></div>
          <div><dt>Archives sauvées</dt><dd>{game.scores.rescued}</dd></div>
        </dl>
        <p className="rule">Cette fin : {ending.rule}</p>

        <div className="row">
          <button className="primary" onClick={() => dispatch({ type: "game:restart" })}>Rejouer</button>
          <button onClick={close}>Explorer le hall <kbd>Échap</kbd></button>
        </div>
      </section>
    </div>
  );
}
