// "Votre 2046" — the ending summary (PRD §7.4). Opens after the epilogue, or from the HUD.
import { useState } from "react";
import { BEATS, ENDINGS } from "@shared/museum.js";
import { WALL_MAX } from "@shared/moderation.js";
import { useStore } from "../state/store.js";
import { dispatch, submitWall } from "../net/net.js";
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
        <p className="kicker">{game.ending === "ALLIANCE" ? "VICTOIRE · ALLIANCE" : "EXPÉDITION TERMINÉE"}</p>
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

        <WallForm />

        <div className="row">
          <button className="primary" onClick={() => dispatch({ type: "game:restart" })}>Rejouer</button>
          <button onClick={close}>Explorer le hall <kbd>Échap</kbd></button>
        </div>
      </section>
    </div>
  );
}

// "Laisser un message" for the next visitors (shown on the hall's wall)
function WallForm() {
  const posted = useStore((s) => s.wallPosted);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);

  if (posted) return <p className="wall-done" role="status">{msg?.text || "Votre message est sur le mur du hall."}</p>;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const res = await submitWall(text);
    setBusy(false);
    setMsg(res.ok ? { ok: true, text: "Merci ! Votre message est affiché sur le mur du hall." } : { ok: false, text: res.error });
  };

  return (
    <form className="wall-form" onSubmit={submit}>
      <h3><label htmlFor="wall-text">Laisser un message au futur</label></h3>
      <p className="hint" id="wall-hint">Il sera lu par les prochains visiteurs. Bienveillance de rigueur.</p>
      <textarea id="wall-text" value={text} maxLength={WALL_MAX} rows={3} aria-describedby="wall-hint wall-count wall-status"
        onChange={(e) => setText(e.target.value)} />
      <div className="wall-row">
        <span id="wall-count" className="muted">{text.length} / {WALL_MAX}</span>
        <button type="submit" disabled={busy || text.trim().length < 3}>Publier sur le mur</button>
      </div>
      <p id="wall-status" role={msg && !msg.ok ? "alert" : "status"} className={msg && !msg.ok ? "danger" : ""}>{msg?.text || ""}</p>
    </form>
  );
}
