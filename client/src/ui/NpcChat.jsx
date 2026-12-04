// Free conversation with a game character, answered by the AI service through the game server.
// Never blocks: when the server or the AI is unavailable, the character answers with its
// scripted line and the conversation stays usable. Players are told the replies are AI-generated.
import { useEffect, useRef, useState } from "react";
import { useStore } from "../state/store.js";
import { askNpc } from "../net/net.js";
import { useDialog } from "./useDialog.js";
import { sfx } from "../audio/sfx.js";

const SUGGEST = ["Qui êtes-vous ?", "Qu'est-ce qui se passe ici ?", "Qu'est-ce qui vous fait peur ?", "Un conseil pour moi ?"];
const histories = new Map(); // npcId -> [{role, content}] kept for this visit

export default function NpcChat() {
  const c = useStore((s) => s.npcChat);
  if (!c) return null;
  return <ChatBody key={c.id} c={c} />;
}

function ChatBody({ c }) {
  const [log, setLog] = useState(() => histories.get(c.id) || [{ role: "assistant", content: c.hello }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const voice = useStore((s) => s.settings.voice);
  const close = () => { histories.set(c.id, log); useStore.setState({ npcChat: null }); };
  const ref = useDialog(true, (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  const end = useRef(), input = useRef();
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [log, busy]);
  useEffect(() => { input.current?.focus(); }, []);

  const send = async (q) => {
    q = q.trim();
    if (q.length < 2 || busy) return;
    const next = [...log, { role: "user", content: q }];
    setLog(next); setText(""); setBusy(true); sfx("click");
    const r = await askNpc(c.id, q, next.slice(0, -1).slice(-8));
    setBusy(false);
    if (!r.ok) setOffline(true);
    const reply = r.ok ? r.text : c.fallback;
    setLog((l) => [...l, { role: "assistant", content: reply, ai: r.ok }]);
    if (voice && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(reply); u.lang = "fr-FR"; speechSynthesis.cancel(); speechSynthesis.speak(u); }
  };

  return <div className="encounter-backdrop">
    <section ref={ref} className="encounter-card npc-chat" role="dialog" aria-modal="true" aria-labelledby="chat-title" style={{ "--era-color": c.color || "#22d3ee" }}>
      <div className="encounter-eyebrow"><span>{c.year}  |  CONVERSATION LIBRE</span><button onClick={close} aria-label="Fermer la conversation">X</button></div>
      <h2 id="chat-title">{c.name}</h2>
      <p className="encounter-role">{c.role}</p>
      <div className="chat-log" aria-live="polite">
        {log.map((m, i) => <p key={i} className={m.role === "user" ? "me" : "them"}><b>{m.role === "user" ? "Vous" : c.name}</b>{m.content}</p>)}
        {busy && <p className="them typing"><b>{c.name}</b><span>. . .</span></p>}
        <div ref={end} />
      </div>
      <div className="chat-suggest">{SUGGEST.map((s) => <button key={s} disabled={busy} onClick={() => send(s)}>{s}</button>)}</div>
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <label htmlFor="chat-input" className="sr-only">Votre question</label>
        <input id="chat-input" ref={input} value={text} maxLength={300} autoComplete="off" placeholder={`Posez votre question à ${c.name}...`} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="mission-primary" disabled={busy || text.trim().length < 2}>Envoyer</button>
      </form>
      <footer>{offline ? "IA indisponible pour le moment : réponses écrites à l'avance." : "Personnage fictif  |  réponses générées par une IA, qui peut se tromper"}<span>ÉCHAP  |  FERMER</span></footer>
    </section>
  </div>;
}
