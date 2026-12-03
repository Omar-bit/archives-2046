// Full-screen archive reel: real photos (slow cinematic push-in) and films, each with its
// caption, author and licence. Skippable; broken or offline media are skipped silently.
import { useEffect, useRef, useState } from "react";
import { useStore } from "../state/store.js";
import { mediaUrl, sourceUrl } from "../game/footage.js";
import { useDialog } from "./useDialog.js";

export function playReel(title, shots) { if (shots?.length) useStore.setState({ reel: { title, shots, key: performance.now() } }); }

export default function Footage() {
  const reel = useStore((s) => s.reel);
  return reel ? <Reel key={reel.key} reel={reel} /> : null;
}

function Reel({ reel }) {
  const [i, setI] = useState(0);
  const [failed, setFailed] = useState(0);
  const reduced = useStore((s) => s.settings.reducedMotion);
  const muted = useStore((s) => s.settings.sound === false);
  const close = () => useStore.setState({ reel: null });
  const shot = reel.shots[i];
  const next = () => (i + 1 < reel.shots.length ? setI(i + 1) : close());
  const ref = useDialog(true, (ev) => {
    if (ev.key === "Escape") close();
    if (ev.key === "ArrowRight" || ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); next(); }
    if (ev.key === "ArrowLeft") setI(Math.max(0, i - 1));
  });
  const timer = useRef();
  useEffect(() => { // images advance by themselves; films advance when they end
    clearTimeout(timer.current);
    if (shot?.type === "image") timer.current = setTimeout(next, 6500 + shot.caption.length * 25);
    return () => clearTimeout(timer.current);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const skipBroken = () => { setFailed((n) => n + 1); if (failed + 1 >= reel.shots.length) close(); else next(); };
  if (!shot) return null;
  return (
    <div className="reel" role="dialog" aria-modal="true" aria-label={reel.title} ref={ref}>
      <div className="reel-stage">
        {shot.type === "image"
          ? <img key={shot.file} src={mediaUrl(shot.file, 1600)} alt={shot.caption} className={reduced ? "" : `kb kb${i % 3}`} onError={skipBroken} />
          : <video key={shot.file} src={mediaUrl(shot.file)} autoPlay playsInline muted={muted} controls onEnded={next} onError={skipBroken} />}
        <div className="reel-grain" aria-hidden />
      </div>
      <div className="reel-top"><span className="reel-rec" aria-hidden />{reel.title}<span className="reel-count">{i + 1} / {reel.shots.length}</span></div>
      <div className="reel-bottom">
        <p className="reel-caption" aria-live="polite">{shot.caption}</p>
        <a className="reel-credit" href={sourceUrl(shot.file)} target="_blank" rel="noreferrer">
          {shot.type === "video" ? "Film" : "Photo"} : {shot.credit}  |  {shot.license}  |  Wikimedia Commons
        </a>
        <div className="reel-bar">{reel.shots.map((_, k) => <i key={k} className={k < i ? "done" : k === i ? "now" : ""} />)}</div>
        <div className="reel-actions">
          <button onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}>Précédent</button>
          <button className="mission-primary" onClick={next}>{i + 1 < reel.shots.length ? "Suivant" : "Retour au jeu"}</button>
          <button onClick={close}>Fermer (Échap)</button>
        </div>
      </div>
    </div>
  );
}
