// Free conversation with a game character, filmed like a film scene: the camera closes in on the
// character's face (Player.jsx), letterbox bars, the reply is spoken aloud with lip-sync and
// shown as a subtitle at the bottom, revealed in step with the voice. Your question goes in the
// box under the subtitle. Answers come from the AI service through the game server; when it is
// unavailable, the character answers with a written line and the scene stays usable.
import { useEffect, useRef, useState } from "react";
import { useStore } from "../state/store.js";
import { askNpc } from "../net/net.js";
import { useDialog } from "./useDialog.js";
import { sfx } from "../audio/sfx.js";
import { speak, stopSpeaking, lip, lipPos, hasNaturalVoice } from "../world/lipsync.js";

const SUGGEST = ["Qui êtes-vous ?", "Qu'est-ce qui se passe ici ?", "Qu'est-ce qui vous fait peur ?", "Un conseil pour moi ?"];
const histories = new Map(); // npcId -> [{role, content}] kept for this visit

export default function NpcChat() {
  const c = useStore((s) => s.npcChat);
  if (!c) return null;
  return <ChatScene key={c.id} c={c} />;
}

function ChatScene({ c }) {
  const [log, setLog] = useState(() => histories.get(c.id) || []);
  const [line, setLine] = useState(null);       // what the character is saying now
  const [asked, setAsked] = useState("");       // the player's last question
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const voiceOn = useStore((s) => s.settings.npcVoice !== false);
  const calm = useStore((s) => s.settings.playStyle === "calm" || s.settings.bigText);
  const sub = useRef(), input = useRef();
  const close = () => { stopSpeaking(); histories.set(c.id, log); useStore.setState({ npcChat: null }); };
  const ref = useDialog(true, (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });

  const say = (t) => { setLine(t); speak(c.name, t, { voice: voiceOn, female: c.female, rate: calm ? 0.9 : 1 }); };

  // the character greets you when the scene opens
  useEffect(() => { say(log.length ? "Vous revoilà. Je vous écoute." : c.hello); input.current?.focus(); return stopSpeaking; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // subtitle revealed with the voice (the words already spoken are bright, the rest dim)
  useEffect(() => {
    let raf;
    const loop = () => {
      const el = sub.current;
      if (el && line != null) {
        const n = lip.text === line && !lip.done ? Math.ceil(lipPos()) : line.length;
        el.firstChild.textContent = line.slice(0, n);
        el.lastChild.textContent = line.slice(n);
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [line]);

  const send = async (q) => {
    q = q.trim();
    if (q.length < 2 || busy) return;
    stopSpeaking();
    const next = [...log, { role: "user", content: q }];
    setLog(next); setText(""); setAsked(q); setBusy(true); setLine(null); sfx("click");
    const r = await askNpc(c.id, q, next.slice(0, -1).slice(-8));
    setBusy(false);
    if (!r.ok) setOffline(true);
    const reply = r.ok ? r.text : c.fallback;
    setLog((l) => [...l, { role: "assistant", content: reply }]);
    say(reply);
    input.current?.focus();
  };

  return <div className="talk-scene" ref={ref} role="dialog" aria-modal="true" aria-labelledby="talk-name">
    <div className="talk-bar top">
      <span className="talk-tag">{c.year}  |  CONVERSATION</span>
      <span className="talk-who"><b id="talk-name">{c.name}</b>  {c.role}</span>
      <span className="talk-actions">
        <button aria-pressed={voiceOn} onClick={() => { stopSpeaking(); useStore.setState((s) => ({ settings: { ...s.settings, npcVoice: !voiceOn } })); }}>{voiceOn ? "Voix : oui" : "Voix : non"}</button>
        <button onClick={close}>Terminer <kbd>Échap</kbd></button>
      </span>
    </div>
    <div className="talk-bottom">
      {asked && <p className="talk-asked">Vous : « {asked} »</p>}
      <p className="talk-sub" aria-live="polite">
        <span className="talk-speaker" style={{ color: c.color || "#67e8f9" }}>{c.name}</span>
        {busy ? <span className="talk-thinking" aria-label={`${c.name} réfléchit`}>. . .</span>
          : <span ref={sub}><span className="said" /><span className="tosay" /></span>}
      </p>
      <form className="talk-form" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <label htmlFor="talk-input" className="sr-only">Votre réponse à {c.name}</label>
        <input id="talk-input" ref={input} value={text} maxLength={300} autoComplete="off" placeholder={`Répondre à ${c.name}...`} onChange={(e) => setText(e.target.value)} disabled={busy} />
        <button type="submit" className="mission-primary" disabled={busy || text.trim().length < 2}>Dire</button>
      </form>
      <div className="talk-suggest">{SUGGEST.map((s) => <button key={s} disabled={busy} onClick={() => send(s)}>{s}</button>)}</div>
      <p className="talk-note">{offline ? "IA indisponible pour le moment : réponses écrites à l'avance." : "Personnage fictif  |  réponses générées par une IA, qui peut se tromper"}
        {voiceOn && !hasNaturalVoice() && <>  |  Astuce : pour des voix humaines, jouez dans Microsoft Edge ou Chrome</>}</p>
    </div>
  </div>;
}
