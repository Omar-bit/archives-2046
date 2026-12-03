// Story beat choice (PRD §7.3). Opens whenever game.pendingBeat is set — solo resolves instantly,
// online shows live votes and the 20 s countdown. Keyboard: Tab / 1-2-3 / Enter.
import { useEffect, useState } from "react";
import { BEATS, MUSEUM } from "@shared/museum.js";
import { useStore } from "../state/store.js";
import { dispatch } from "../net/net.js";
import { useDialog } from "./useDialog.js";

export default function ChoiceModal() {
  const pb = useStore((s) => s.game.pendingBeat);
  const { players, myId, mode, beatEndsAt } = useStore();
  const beat = pb && BEATS[pb.beatId];
  const myVote = pb?.votes?.[myId];
  const vote = (optionId) => beat && dispatch({ type: "beat:vote", beatId: pb.beatId, optionId });

  const ref = useDialog(!!beat, (e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= beat.options.length) { e.preventDefault(); vote(beat.options[n - 1].id); }
  });

  const remaining = useCountdown(pb?.deadline ? beatEndsAt ?? pb.deadline : null);
  if (!beat) return null;

  const room = MUSEUM.rooms[beat.roomIndex];
  const online = mode === "online";
  const voters = (optionId) => Object.entries(pb.votes).filter(([, o]) => o === optionId).map(([id]) => players[id]?.name || "?");
  const oracle = beat.speaker === "ORACLE";

  return (
    <div className="modal-backdrop">
      <section ref={ref} className={`choice panel ${oracle ? "oracle" : ""}`} role="dialog" aria-modal="true"
        aria-labelledby="choice-title" aria-describedby="choice-context" style={{ "--c": oracle ? "#ef4444" : room.color }}>
        <p className="kicker">{room.era} · Choix de l'époque</p>
        <h2 id="choice-title">{beat.prompt}</h2>
        <p id="choice-context" className="context">{beat.context}</p>

        <ol className="options">
          {beat.options.map((o, i) => {
            const names = voters(o.id);
            const mine = myVote === o.id;
            return (
              <li key={o.id}>
                <button className={mine ? "chosen" : ""} aria-pressed={mine} onClick={() => vote(o.id)}>
                  <kbd>{i + 1}</kbd>
                  <span className="label">{o.label}</span>
                  {mine && <span className="mine">✓ Votre vote</span>}
                  {online && <span className="count" aria-label={`${names.length} vote(s)`}>{names.length}</span>}
                </button>
                {online && names.length > 0 && <p className="voters">{names.join(", ")}</p>}
              </li>
            );
          })}
        </ol>

        {online && (
          <p className="vote-status" role="status" aria-live="polite">
            {myVote ? "Vote enregistré. En attente des autres…" : "La majorité décide."}
            {remaining != null && <> · <span className="timer">{remaining} s</span></>}
          </p>
        )}
        <p className="hint">Touches <kbd>1</kbd> <kbd>2</kbd>{beat.options.length > 2 && <> <kbd>3</kbd></>} ou <kbd>Tab</kbd> puis <kbd>Entrée</kbd></p>
      </section>
    </div>
  );
}

function useCountdown(endsAt) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [endsAt]);
  return endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : null;
}
