// The hub: a plain web page of world cards (no 3D). Each world has its own route (/monde/<id>),
// the menu lives at /mondes, and ?annee=YYYY keeps only the worlds of that year and before
// (the past and the current era). Browser back from a world returns here.
import { useEffect, useState } from "react";
import { useStore } from "../state/store.js";
import { DESTINATIONS, travelTo } from "../world/travel.js";
import { leave } from "../net/net.js";

export const WORLDS = DESTINATIONS.filter((d) => d.id && d.kind !== "museum");
const YEARS = [...new Set(WORLDS.map((w) => w.year))].sort((a, b) => a - b);

// ── routes ──
const readYear = () => { const y = parseInt(new URLSearchParams(location.search).get("annee"), 10); return Number.isFinite(y) ? y : null; };
const worldFromPath = () => { const m = location.pathname.match(/^\/monde\/([\w-]+)/); return m && WORLDS.find((w) => w.id === m[1]) ? m[1] : null; };
export function currentWorldId(s) {
  if (s.escale) return s.escale;
  if (s.expedition != null) return `era${s.expedition}`;
  return null;
}
function go(path, replace = false) {
  if (location.pathname + location.search === path) return;
  history[replace ? "replaceState" : "pushState"](null, "", path);
}
export function backToMenu() {
  document.exitPointerLock?.();
  useStore.setState({ escale: false, expedition: null, cinematic: null, showTravel: false, encounter: null, plaque: null, tnFact: null, puzzlePanel: null, discovery: null, reel: null, interior: null, npcChat: null });
}

// keeps the URL and the world in step (both ways), mounted while playing
export function RouteSync() {
  useEffect(() => {
    const wanted = worldFromPath();
    if (wanted) travelTo(wanted);
    else go(`/mondes${location.search}`, true);
    let last = currentWorldId(useStore.getState());
    const off = useStore.subscribe((s) => {
      const id = currentWorldId(s);
      if (id === last) return;
      last = id;
      const keep = readYear() != null ? `?annee=${readYear()}` : "";
      go(id ? `/monde/${id}${keep}` : `/mondes${keep}`);
    });
    const pop = () => {
      const id = worldFromPath(), cur = currentWorldId(useStore.getState());
      if (id === cur) return;
      if (id) travelTo(id); else backToMenu();
    };
    window.addEventListener("popstate", pop);
    return () => { off(); window.removeEventListener("popstate", pop); };
  }, []);
  return null;
}

export default function WorldMenu() {
  const [year, setYear] = useState(readYear);
  const s = useStore();
  useEffect(() => { const pop = () => setYear(readYear()); window.addEventListener("popstate", pop); return () => window.removeEventListener("popstate", pop); }, []);
  const pick = (y) => { setYear(y); go(y == null ? "/mondes" : `/mondes?annee=${y}`); };
  const shown = WORLDS.filter((w) => year == null || w.year <= year).sort((a, b) => a.year - b.year);
  const seen = (w) => w.kind === "era" ? s.game.expeditions?.[w.era]?.completed : false;
  return (
    <main className="worlds">
      <header className="worlds-head">
        <div>
          <p className="worlds-kicker">Les Archives de 2046</p>
          <h1>Choisissez un monde</h1>
          <p className="muted">Chaque carte ouvre un monde à explorer. Filtrez par année pour ne garder que les époques passées et l'époque en cours.</p>
        </div>
        <button className="worlds-quit" onClick={() => { leave(); history.pushState(null, "", "/"); useStore.setState({ screen: "lobby" }); }}>Quitter</button>
      </header>
      <nav className="worlds-years" aria-label="Filtrer par année">
        <button aria-pressed={year == null} onClick={() => pick(null)}>Toutes</button>
        {YEARS.map((y) => <button key={y} aria-pressed={year === y} onClick={() => pick(y)}>{y}</button>)}
      </nav>
      {year != null && <p className="muted worlds-note">Jusqu'à {year} : {shown.length} monde{shown.length > 1 ? "s" : ""}. Lien à partager : <code>{location.origin}/mondes?annee={year}</code></p>}
      <ul className="worlds-grid">
        {shown.map((w) => (
          <li key={w.id}>
            <a className="world-card" href={`/monde/${w.id}${year != null ? `?annee=${year}` : ""}`} style={{ "--c": w.color }}
              onClick={(e) => { e.preventDefault(); travelTo(w.id); }}>
              <span className="world-year">{w.yearLabel}</span>
              {year != null && <span className="world-tag">{w.year === year ? "Époque actuelle" : "Passé"}</span>}
              {seen(w) && <span className="world-tag done">Mission accomplie</span>}
              <span className="world-title">{w.label}</span>
              <span className="world-sub">{w.sub}</span>
              <span className="world-go">Entrer →</span>
            </a>
          </li>
        ))}
      </ul>
      {!shown.length && <p className="muted">Aucun monde avant {year}.</p>}
    </main>
  );
}
