import { useEffect, useRef } from "react";
import { MUSEUM } from "@shared/museum.js";
import { useStore } from "../state/store.js";

export default function Plaque() {
  const ex = useStore((s) => s.plaque);
  const btn = useRef();
  const close = () => useStore.setState({ plaque: null });
  useEffect(() => {
    if (!ex) return;
    btn.current?.focus();
    const key = (e) => { if (["Escape", "KeyE", "Enter"].includes(e.code)) { e.preventDefault(); close(); } };
    const id = setTimeout(() => window.addEventListener("keydown", key), 150);
    return () => { clearTimeout(id); window.removeEventListener("keydown", key); };
  }, [ex]);
  if (!ex) return null;
  const room = MUSEUM.rooms[ex.roomIndex];
  return (
    <div className="plaque-backdrop" onClick={close}>
      <article className="plaque panel" role="dialog" aria-modal="true" aria-labelledby="plaque-title"
        onClick={(e) => e.stopPropagation()} style={{ "--c": room.color }}>
        <header>
          <span className="year">{ex.year}</span>
          <span className={`badge ${ex.kind}`}>{ex.kind === "real" ? "Réel" : "Vision du futur"}</span>
        </header>
        <h2 id="plaque-title">{ex.title}</h2>
        <p className="by">{ex.by}</p>
        <p>{ex.text}</p>
        <button ref={btn} onClick={close}>Fermer <kbd>Échap</kbd></button>
      </article>
    </div>
  );
}
