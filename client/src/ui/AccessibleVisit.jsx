// Same content as the 3D museum, as semantic HTML: screen readers, keyboard, low-end devices.
import { MUSEUM, BEATS, ENDINGS, beatForRoom } from "@shared/museum.js";
import { useStore } from "../state/store.js";

export default function AccessibleVisit() {
  return (
    <div className="visit">
      <header className="visit-header">
        <button onClick={() => useStore.setState({ screen: "lobby" })}>← Retour</button>
        <h1>{MUSEUM.title} — visite accessible</h1>
        <nav aria-label="Salles du musée">
          <ul>
            {MUSEUM.rooms.map((r) => <li key={r.id}><a href={`#${r.id}`}>{r.era} · {r.name}</a></li>)}
            <li><a href="#fins">Fins possibles</a></li>
          </ul>
        </nav>
      </header>
      <main>
        {MUSEUM.rooms.map((room, i) => (
          <section key={room.id} id={room.id} aria-labelledby={`h-${room.id}`} style={{ "--c": room.color }}>
            <h2 id={`h-${room.id}`}><span className="era">{room.era}</span> {room.name}</h2>
            <p className="intro">{room.intro}</p>
            {room.exhibits.map((ex) => (
              <article key={ex.id}>
                <h3>{ex.title} <span className="year">({ex.year})</span></h3>
                <p className="meta">{ex.by} · <em>{ex.kind === "real" ? "Fait réel" : "Vision du futur"}</em></p>
                <p>{ex.text}</p>
              </article>
            ))}
            <BeatCard roomIndex={i} />
          </section>
        ))}
        <section id="fins" aria-labelledby="h-fins" style={{ "--c": "#fbbf24" }}>
          <h2 id="h-fins"><span className="era">2046</span> Fins possibles</h2>
          <p className="intro">Vos quatre choix modifient deux scores, la confiance et le chaos. Ensemble, ils décident du monde de 2046.</p>
          {Object.entries(ENDINGS).map(([id, e]) => (
            <article key={id} className="ending-card" style={{ "--c": e.color }}>
              <h3>{e.title}</h3>
              <p className="meta">Condition : {e.rule}</p>
              <p>{e.summary}</p>
              {e.epilogue.map((l, k) => <p key={k}>{l}</p>)}
              <p><strong>Exposé dans le hall : {e.exhibit.title}</strong> ({e.exhibit.by}, <em>Vision du futur</em>). {e.exhibit.text}</p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}

// The choice that closes each era, with its possible answers (no spoilers about the scores).
function BeatCard({ roomIndex }) {
  const id = beatForRoom(roomIndex);
  if (!id) return null;
  const beat = BEATS[id];
  return (
    <aside className="beat" aria-label="Choix de l'époque">
      <h3>Choix de l'époque : {beat.prompt}</h3>
      <p className="meta">{beat.context}</p>
      <ul>{beat.options.map((o) => <li key={o.id}>{o.label}</li>)}</ul>
    </aside>
  );
}
