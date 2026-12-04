import { useEffect, useRef, useState } from "react";
import { MUSEUM, ENDINGS } from "@shared/museum.js";
import { ROOM_COUNT, memoryProgress } from "@shared/game.js";
import { useStore } from "../state/store.js";
import { KINDS } from "../game/eraCulture.js";
import { input } from "../state/input.js";
import { leave, serverTime } from "../net/net.js";
import { RANKS, rankOf, COMBO_MS } from "../game/progress.js";
import { ECHO_TOTAL } from "../game/echoCount.js";
import { DESTINATIONS, travelTo } from "../world/travel.js";
import { backToMenu } from "./WorldMenu.jsx";
import { co } from "../world/Concert.jsx";
import { combat } from "../world/combat.js";

const PHASE = { PAST: "Le passé", COLLAPSE: "⚠ 2033 — Effondrement", RESCUE: "Sauvetage", ENDING: "2046" };

export default function HUD() {
  const s = useStore();
  const room = MUSEUM.rooms[s.currentRoom];
  const restoredCount = s.game.rooms.filter((r) => r.restored).length;
  const t = s.nearTarget;

  if (s.photo) return <div className="hud"><div className="photo-hint">MODE PHOTO  |  P pour revenir</div></div>;
  if (s.npcChat) return null;
  return (
    <div className="hud">
      <div className="hud-top-left panel" style={s.expedition != null || s.escale ? { display: "none" } : undefined}>
        <div className="era" style={{ color: room.color }}>{room.era}</div>
        <div className="room-name">{room.name}</div>
        <div className={`phase ${s.game.phase === "COLLAPSE" || s.game.phase === "RESCUE" ? "danger" : ""}`}>
          {s.game.ending ? `2046 : ${ENDINGS[s.game.ending].title}` : PHASE[s.game.phase]}
        </div>
        <div className="progress" aria-label={`Mémoires restaurées : ${restoredCount} sur ${ROOM_COUNT - 1}`}>
          {Array.from({ length: ROOM_COUNT - 1 }, (_, i) => (
            <span key={i} className={s.game.rooms[i].restored ? "on" : ""} style={{ "--c": MUSEUM.rooms[i].color }} />
          ))}
        </div>
        <Objective />
      </div>
      <RescueTimer />

      <div className="hud-top-right panel">
        {s.mode === "online"
          ? <><div>Salle <b className="code">{s.roomCode}</b>{!s.connected && <span className="danger"> · déconnecté</span>}</div>
              <div className="muted">{Object.values(s.players).map((p) => p.name).join(", ")}</div></>
          : <div>Mode solo</div>}
        <div className="hud-buttons">
          {s.game.ending && <button onClick={() => useStore.setState({ endingOpen: true })}>Votre 2046</button>}
          {s.mode === "online" && (
            <button onClick={() => useStore.setState((x) => ({ showDevice: !x.showDevice }))} aria-expanded={s.showDevice}>
              Téléphone{s.phonePaired ? " (relié)" : ""}
            </button>
          )}
          <button className="travel-btn" onClick={backToMenu}>Menu des mondes (M)</button>
          <button aria-pressed={(s.settings.view ?? "first") === "first"} onClick={() => useStore.setState((x) => ({ settings: { ...x.settings, view: (x.settings.view ?? "first") === "first" ? "third" : "first" } }))}>
            {(s.settings.view ?? "first") === "first" ? "Vue : 1re personne (X)" : "Vue : 3e personne (X)"}</button>
          <button onClick={() => useStore.setState({ showJournal: true })}>Carnet (J)</button>
          <button className="travel-btn" aria-expanded={!!s.showTravel} onClick={() => { document.exitPointerLock?.(); useStore.setState((x) => ({ showTravel: !x.showTravel })); }}>Voyager (V)</button>
          <button aria-expanded={!!s.showSettings} onClick={() => useStore.setState((x) => ({ showSettings: !x.showSettings }))}>Réglages</button>
          <button onClick={() => useStore.setState((x) => ({ showHelp: !x.showHelp }))}>Aide (H)</button>
          <button onClick={() => { leave(); document.exitPointerLock?.(); useStore.setState({ screen: "lobby" }); }}>Quitter</button>
        </div>
      </div>

      {s.showSettings && <div className="settings-pop panel" role="group" aria-label="Réglages">
          <button aria-pressed={s.settings.sound !== false} onClick={() => useStore.setState((x) => ({ settings: { ...x.settings, sound: x.settings.sound === false } }))}>{s.settings.sound !== false ? "Son : oui" : "Son : non"}</button>
          <button aria-pressed={s.settings.quality !== "low"} onClick={() => useStore.setState((x) => ({ settings: { ...x.settings, quality: x.settings.quality === "low" ? "high" : "low", qualityLocked: true } }))}>{s.settings.quality === "low" ? "Graphismes : légers" : "Graphismes : réalistes"}</button>
          <button aria-pressed={!!s.settings.voice} onClick={() => { if (s.settings.voice) window.speechSynthesis?.cancel(); useStore.setState((x) => ({ settings: { ...x.settings, voice: !x.settings.voice } })); }}>{s.settings.voice ? "Voix : oui" : "Voix : non"}</button>
          <button aria-pressed={!!s.settings.bigText} onClick={() => useStore.setState((x) => ({ settings: { ...x.settings, bigText: !x.settings.bigText } }))}>Texte {s.settings.bigText ? "A+" : "A"}</button>
      </div>}

      <div className={`crosshair ${s.aimTarget ? "locked" : ""}`} aria-hidden />
      <CombatHUD />
      {s.aimTarget && !s.plaque && (
        <div className="aim-label" role="status"><kbd>F</kbd> / clic : {s.aimTarget.label}</div>
      )}
      <button className="touch-only fire-btn" aria-label="Tirer le chrono-rayon"
        onClick={() => { input.fire = true; input.fireFromKeys = true; }}>Tirer</button>
      <button className="touch-only jump-btn" aria-label="Sauter" onClick={() => (input.jump = true)}>Sauter</button>

      {t && !s.plaque && !s.game.pendingBeat && !s.endingOpen && (
        <div className="prompt" role="status">
          <kbd>E</kbd> {t.type === "exhibit" ? `Lire : ${t.exhibit.title}` : t.label}
          <button className="touch-only" onClick={() => (input.interact = true)}>Interagir</button>
        </div>
      )}

      {s.caption && (
        <div className={`caption mood-${s.caption.mood || "warm"} ${s.caption.speaker === "ORACLE" ? "oracle" : ""} ${s.caption.speaker === "Épilogue" ? "epilogue" : ""}`}
          role="status" aria-live="polite">
          <span className="speaker">{s.caption.speaker}</span>
          {s.caption.source === "ai" && <span className="ia-badge" title="Réplique générée par une IA">IA<span className="sr-only"> (réplique générée)</span></span>}
          {" "}{s.caption.text}
        </div>
      )}

      {s.toast && <div className="toast" role="status">{s.toast}</div>}
      {s.alert > 0.5 && <div className="alert-overlay" aria-hidden />}

      {s.showHelp && (
        <div className="help panel">
          <h2>Commandes</h2><p>Objectif Alliance : restaurez les quatre noyaux, privilégiez la coopération (confiance ≥ 2, chaos ≤ 1). Chaque époque demande aussi trois souvenirs ravivés. Le sauvetage reste terminable si le compte à rebours expire.</p>
          <ul>
            <li><kbd>Z Q S D</kbd> / <kbd>W A S D</kbd> / flèches : se déplacer</li>
            <li>Souris (clic pour verrouiller) ou <kbd>←</kbd><kbd>→</kbd> <kbd>PgUp</kbd><kbd>PgDn</kbd> : viser</li>
            <li><kbd>F</kbd> / clic gauche : chrono-rayon (visée assistée au clavier) · <kbd>Espace</kbd> : sauter (maintenir = plus haut) · <kbd>C</kbd> : roulade d'esquive (les tirs ratent)</li>
            <li>Dans les rues des époques : <kbd>E</kbd> près de la voiture libre pour conduire (<kbd>Z</kbd>/<kbd>S</kbd> accélérer et freiner, <kbd>Q</kbd>/<kbd>D</kbd> tourner, <kbd>Espace</kbd> frein à main, <kbd>Maj</kbd> plus vite). Les panneaux au bord de la route racontent l'année à la radio. Les portes éclairées ouvrent des maisons à visiter.</li>
            <li>Le rayon pousse les objets : caisses, bidons et débris réagissent aux tirs et aux explosions</li>
            <li><kbd>J</kbd> : carnet d'époque (cultures, personnalités, innovations, mentalités découvertes)</li>
            <li><kbd>Maj</kbd> : courir · <kbd>E</kbd> / <kbd>Entrée</kbd> : interagir, lire une plaque</li>
            <li><kbd>V</kbd> : Voyager, aller directement dans n'importe quel monde (époques, Tunisie, Berlin 2006)</li>
            <li><kbd>P</kbd> : mode photo (cache l'interface)</li>
            <li><kbd>K</kbd> : revoir « Comment jouer »</li>
            <li>Mobile : joystick à gauche, glisser à droite pour viser, bouton « Tirer »</li>
          </ul>
          <p>Tirez sur les souvenirs effacés pour les raviver et revivre l'événement. Chaque noyau est verrouillé par une énigme : approchez-vous et appuyez sur <kbd>E</kbd> pour la lire au clavier. Restaurez ensuite le noyau, puis faites un choix : il ouvre la porte suivante et façonne votre 2046.</p>
        </div>
      )}

      {s.showDevice && s.mode === "online" && <DevicePairing code={s.roomCode} pid={s.myId} paired={s.phonePaired} />}

      <TouchControls />
      <RunHUD />
      <KeyLegend />
      <HowToPlay />
      {(s.escale || s.interior) && <TnHUD />}
      {s.escale === "concert" && <RhythmHUD />}
      {s.showTravel && <TravelMenu />}
      <CinematicOverlay />
    </div>
  );
}

// QR code that opens /device on a phone, bound to this player's seat (optional companion)
function DevicePairing({ code, pid, paired }) {
  const [src, setSrc] = useState(null);
  const url = `${window.location.origin}/device?room=${encodeURIComponent(code)}&pid=${encodeURIComponent(pid)}`;
  useEffect(() => {
    let live = true;
    import("qrcode").then((QR) => QR.toDataURL(url, { margin: 1, width: 220, color: { dark: "#0b1020", light: "#e2e8f0" } }))
      .then((d) => live && setSrc(d)).catch(() => {});
    return () => { live = false; };
  }, [url]);
  return (
    <section className="device-pairing panel" aria-labelledby="dev-title">
      <h2 id="dev-title">Chrono-dispositif</h2>
      <p>Scannez avec votre téléphone (même réseau) : secouez-le pendant le sauvetage pour gagner du temps. Facultatif.</p>
      {src ? <img src={src} width="220" height="220" alt="QR code du chrono-dispositif" /> : <p>Génération du QR code…</p>}
      <p className="muted"><a href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, "")}</a></p>
      <p role="status">{paired ? "Téléphone relié." : "Aucun téléphone relié."}</p>
      {window.location.hostname === "localhost" && <p className="muted">Astuce : ouvrez le jeu via l'adresse IP de l'ordinateur pour que le téléphone le trouve.</p>}
      <button onClick={() => useStore.setState({ showDevice: false })}>Fermer</button>
    </section>
  );
}

// What to do next in the current room (text, not colour, carries the information)
function objectiveFor(s) {
  const g = s.game, i = s.currentRoom;
  if (g.pendingBeat) return "Faites votre choix.";
  if (i === ROOM_COUNT - 1) return g.ending ? "Découvrez votre 2046." : "Restaurez toutes les mémoires.";
  const r = g.rooms[i], pz = r.puzzle;
  if (r.restored) return "La porte suivante est ouverte : avancez vers la salle suivante.";
  if (pz?.status === "active") {
    const d = pz.data;
    switch (pz.type) {
      case "timeline": return `Ravivez les souvenirs dans l'ordre chronologique (${d?.placed.length ?? 0}/5).`;
      case "decoder": return `Décodez le signal du terminal LIGO — canal ${d?.round ?? 1}/3 (${d?.input.length ?? 0}/4).`;
      case "plates": return `Activez les ${d?.n ?? 2} plaques en même temps.`;
      case "rescue": return `Abattez les drones, sauvez les éclats (${d?.collected.filter(Boolean).length ?? 0}/4).`;
    }
  }
  const memories = memoryProgress(g, i);
  if (memories.found < memories.needed) return `Visez les objets gris qui scintillent et tirez (F ou clic) pour raviver ${memories.needed} souvenirs (${memories.found}/${memories.needed}).`;
  return "Approchez-vous du noyau lumineux au fond de la salle et appuyez sur E pour le restaurer.";
}

function Objective() {
  const text = useStore(objectiveFor);
  return <div className="objective" role="status" aria-live="polite"><span className="sr-only">Objectif : </span>{text}</div>;
}

function RescueTimer() {
  const pz = useStore((s) => s.game.rooms[3]?.puzzle);
  const [, tick] = useState(0);
  const running = pz?.status === "active" && pz.data?.deadline;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((x) => x + 1), 250);
    return () => clearInterval(id);
  }, [running]);
  if (!running) return null;
  const left = Math.max(0, Math.ceil((pz.data.deadline - serverTime()) / 1000));
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, "0");
  return (
    <div className={`rescue-timer panel ${left <= 15 ? "urgent" : ""}`} role="timer" aria-label={`Sauvetage : ${left} secondes restantes`}>
      <span className="kicker">Sauvetage</span> <b>{mm}:{ss}</b>
      <span className="muted"> · éclats {pz.data.collected.filter(Boolean).length}/4</span>
    </div>
  );
}

function TouchControls() {
  const base = useRef(), knob = useRef();
  useEffect(() => {
    let joyId = null, lookId = null, ox = 0, oy = 0, lx = 0, ly = 0;
    const start = (e) => {
      for (const tch of e.changedTouches) {
        if (tch.target.closest("button, .panel, .plaque")) continue;
        if (tch.clientX < window.innerWidth / 2 && joyId === null) {
          joyId = tch.identifier; ox = tch.clientX; oy = tch.clientY;
          base.current.style.cssText = `display:block;left:${ox - 50}px;top:${oy - 50}px`;
        } else if (lookId === null) { lookId = tch.identifier; lx = tch.clientX; ly = tch.clientY; }
      }
    };
    const move = (e) => {
      for (const tch of e.changedTouches) {
        if (tch.identifier === joyId) {
          let dx = tch.clientX - ox, dy = tch.clientY - oy;
          const d = Math.hypot(dx, dy), m = 45;
          if (d > m) { dx = dx / d * m; dy = dy / d * m; }
          input.joyX = dx / m; input.joyY = dy / m;
          knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
        } else if (tch.identifier === lookId) {
          input.lookDX += (tch.clientX - lx) * 1.6; input.lookDY += (tch.clientY - ly) * 1.6;
          lx = tch.clientX; ly = tch.clientY;
        }
      }
    };
    const end = (e) => {
      for (const tch of e.changedTouches) {
        if (tch.identifier === joyId) {
          joyId = null; input.joyX = input.joyY = 0;
          base.current.style.display = "none"; knob.current.style.transform = "";
        }
        if (tch.identifier === lookId) lookId = null;
      }
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, []);
  return <div ref={base} className="joy-base"><div ref={knob} className="joy-knob" /></div>;
}

// Letterbox + title cards while a cinematic plays. Skippable at any time.
function CinematicOverlay() {
  const c = useStore((x) => x.cinematic);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!c) return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    const key = (e) => {
      if (e.code === "Escape" || e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        import("../world/cinematic.js").then((m) => m.endCinematic());
      }
    };
    window.addEventListener("keydown", key, true);
    document.body.classList.add("cine-on");
    return () => { clearInterval(id); window.removeEventListener("keydown", key, true); document.body.classList.remove("cine-on"); };
  }, [c]);
  if (!c) return null;
  const t = (performance.now() - c.start) / 1000;
  // failsafe: a cinematic never outlives its length (even if the 3D view stalls)
  if (t > c.dur + 1.5) import("../world/cinematic.js").then((m) => m.endCinematic());
  // one card per slot (kicker / headline / line), the latest one wins
  const slot = (st) => (st === "kicker" ? 0 : st.startsWith("title") || st === "hero" ? 1 : 2);
  const bySlot = [];
  for (const k of c.cards) if (t >= k.at) bySlot[slot(k.style)] = k;
  const shown = bySlot.filter(Boolean);
  return (
    <div className="cine" aria-live="polite">
      <div className="cine-bar top" /><div className="cine-bar bottom" />
      {c.flash != null && t > c.flash && <div className="cine-flash" />}
      <div className="cine-cards">
        {shown.map((k) => <div key={k.at + k.text} className={`cine-card ${k.style}`}>{k.text}</div>)}
      </div>
      <button className="cine-skip" onClick={() => import("../world/cinematic.js").then((m) => m.endCinematic())}>Passer (Échap)</button>
    </div>
  );
}

// Score, combo chain, rank progress, echoes; floating popups and big announcements.
function RunHUD() {
  const run = useStore((x) => x.run);
  const career = useStore((x) => x.career);
  const popups = useStore((x) => x.popups);
  const b = useStore((x) => x.banner);
  const [, tick] = useState(0);
  useEffect(() => {
    if (run.combo < 1) return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [run.combo, run.comboUntil]);
  const left = Math.max(0, run.comboUntil - performance.now()) / COMBO_MS;
  const r = rankOf(career.xp), cur = RANKS[r], next = RANKS[r + 1];
  const pct = next ? (career.xp - cur.xp) / (next.xp - cur.xp) : 1;
  return <>
    <div className="run-hud" aria-label={`Score ${run.score}, rang ${cur.name}`}>
      <div className="run-score">{run.score.toLocaleString("fr-FR")}</div>
      {left > 0 && run.combo > 1 && <div className={`run-combo c${Math.min(8, run.combo)}`}>x{run.combo}<span style={{ transform: `scaleX(${left})` }} /></div>}
      <div className="run-rank"><span>{cur.name}</span><i><b style={{ width: `${pct * 100}%` }} /></i></div>
      <div className="run-echo" title="Échos retrouvés (conservés entre les parties)">Échos {career.echoes.length} / {ECHO_TOTAL}</div>
      <div className="run-pops" aria-hidden>{popups.map((p) => <div key={p.id} className="run-pop">{p.text}<small>{p.label}</small></div>)}</div>
    </div>
    {b && <div key={b.key} className={`run-banner ${b.style || ""}`} role="status">
      <div className="k">{b.kicker}</div><div className="t">{b.title}</div>{b.sub && <div className="s">{b.sub}</div>}
    </div>}
  </>;
}

// Tunisian stopover: current objective and the fact card (real facts, Esc or button to close)
function TnHUD() {
  const obj = useStore((s) => s.tnObjective), f = useStore((s) => s.tnFact);
  const close = () => useStore.setState({ tnFact: null });
  useEffect(() => { if (!f) return; const k = (e) => { if (e.key === "Escape" || e.key === "e" || e.key === "E") close(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [f]);
  return <>
    {obj && <div className="panel" role="status" aria-live="polite" style={{ position: "absolute", top: 16, left: 16, maxWidth: 380, borderLeft: "4px solid #e70013" }}>
      <div style={{ fontSize: 12, letterSpacing: 2, color: "#fca5a5", fontWeight: 700 }}>{({ berlin: "BERLIN, 9 JUILLET 2006", moon: "APOLLO 11  |  20 JUILLET 1969", timeline: "LES ARCHIVES  |  2006 - 2026", concert: "CONCERT HOMMAGE  |  JUILLET 2009", finale: "2033  |  L'EFFACEMENT" })[useStore.getState().escale] || "ESCALE EN TUNISIE"}</div>
      <div style={{ marginTop: 4 }}>{obj}</div>
    </div>}
    {f && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={f.title} style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "rgba(5,7,13,.55)", pointerEvents: "auto" }}>
      <div className="panel" style={{ maxWidth: 520, padding: 24, borderTop: "4px solid #e70013" }}>
        <div style={{ fontSize: 12, letterSpacing: 2, color: KINDS[f.kind]?.color || "#fca5a5", fontWeight: 700 }}>{(KINDS[f.kind]?.label || "Découverte").toUpperCase()}</div>
        <h2 style={{ margin: "8px 0 12px" }}>{f.title}</h2>
        <p style={{ lineHeight: 1.55 }}>{f.text}</p>
        <button autoFocus onClick={close}>Continuer</button>
      </div>
    </div>}
  </>;
}

// "Voyager": jump to any world without replaying the story in order
function TravelMenu() {
  const s = useStore();
  const here = s.escale ? s.escale : s.expedition != null ? `era${s.expedition}` : "museum";
  const unlocked = (i) => i === 0 || s.game.rooms[i - 1]?.restored;
  const close = () => useStore.setState({ showTravel: false });
  useEffect(() => { const k = (e) => { if (e.key === "Escape") close(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  return <div role="dialog" aria-modal="true" aria-label="Voyager vers un monde" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "rgba(5,7,13,.6)", pointerEvents: "auto", zIndex: 1000 }} onClick={close}>
    <div className="panel" style={{ width: "min(640px, 92vw)", padding: 22 }} onClick={(e) => e.stopPropagation()}>
      <div style={{ fontSize: 12, letterSpacing: 2, color: "#67e8f9", fontWeight: 700 }}>VOYAGER</div>
      <h2 style={{ margin: "6px 0 14px" }}>Où voulez-vous aller ?</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
        {DESTINATIONS.filter((d) => !d.hidden && !(d.section && /SAUVER/.test(d.section))).map((d, i) => d.section ? <div key={d.section} style={{ gridColumn: "1 / -1", fontSize: 11, letterSpacing: 2, color: "#fde68a", fontWeight: 700, marginTop: 6 }}>{d.section}</div> : <button key={d.id} autoFocus={i === 2} disabled={d.id === here} onClick={() => travelTo(d.id)}
          style={{ textAlign: "left", padding: "12px 14px", lineHeight: 1.35, opacity: d.id === here ? 0.5 : 1 }}>
          <strong>{d.label}</strong>{d.id === here ? "  (vous êtes ici)" : ""}<br />
          <span style={{ fontSize: 13, opacity: 0.8 }}>{d.sub}{d.kind === "era" && !unlocked(d.era) ? " | visite libre" : ""}</span>
        </button>)}
      </div>
      <p style={{ fontSize: 13, opacity: 0.75, marginTop: 12 }}>Les époques pas encore débloquées dans l'histoire s'ouvrent en visite libre : découvertes et activités, sans changer votre progression.</p>
      <button onClick={close}>Fermer (Échap)</button>
    </div>
  </div>;
}

// Always-visible reminder of the five keys that matter (hidden on touch screens)
function KeyLegend() {
  const hidden = useStore((s) => !!s.cinematic || s.showHowTo);
  if (hidden) return null;
  return <div className="key-legend" aria-hidden>
    <span><kbd>ZQSD</kbd> bouger</span><span><kbd>Espace</kbd> sauter</span><span><kbd>C</kbd> esquiver</span><span><kbd>X</kbd> changer de vue</span><span><kbd>E</kbd> parler / utiliser</span>
    <span><kbd>F</kbd> rayon</span><span><kbd>V</kbd> voyager</span><span><kbd>P</kbd> photo</span><span><kbd>H</kbd> aide</span>
  </div>;
}

// First time only (and K to see again): what the game is, and what to do, in four steps
const HOWTO_KEY = "a2046:howto:v1";
function HowToPlay() {
  const s = useStore();
  const show = s.showHowTo || (!s.cinematic && !s.reel && s.howToAuto !== false && !localStorage.getItem(HOWTO_KEY));
  useEffect(() => { if (show) document.exitPointerLock?.(); }, [show]);
  if (!show) return null;
  const close = () => { try { localStorage.setItem(HOWTO_KEY, "1"); } catch { /* private mode */ } useStore.setState({ showHowTo: false, howToAuto: false }); };
  const steps = [
    ["1", "Suivez l'objectif", "Il est toujours écrit en haut de l'écran. Un repère lumineux montre où aller."],
    ["2", "Approchez et appuyez sur E", "Quand « E » apparaît en bas, vous pouvez parler à quelqu'un, lire, ou lancer une activité."],
    ["3", "Ravivez les souvenirs", "Dans le musée, visez les objets qui scintillent et tirez avec F (ou clic). Traversez les portails pour vivre chaque époque."],
    ["4", "Jouez librement", "V ouvre le menu Voyager : sautez dans n'importe quel monde. Nager en Tunisie, tirer des penalties à Berlin..."]
  ];
  return <div role="dialog" aria-modal="true" aria-label="Comment jouer" className="howto">
    <div className="panel howto-card">
      <div className="howto-kicker">COMMENT JOUER</div>
      <h2>Bienvenue, Archiviste !</h2>
      <p className="howto-lead">Vos souvenirs du passé s'effacent. Revivez les grands moments de l'humanité pour les sauver.</p>
      <ol className="howto-steps">{steps.map(([n, t, d]) => <li key={n}><span className="howto-n">{n}</span><div><strong>{t}</strong><p>{d}</p></div></li>)}</ol>
      <p className="howto-tip">Perdu ? Appuyez sur <kbd>H</kbd> pour l'aide, ou <kbd>K</kbd> pour revoir cet écran.</p>
      <button autoFocus onClick={close} onKeyDown={(e) => e.key === "Escape" && close()}>C'est parti !</button>
    </div>
  </div>;
}

// Concert rhythm game: arrows slide toward the circle; press the key as they reach it
function RhythmHUD() {
  const [, tick] = useState(0);
  useEffect(() => { let id; const loop = () => { tick((n) => n + 1); id = requestAnimationFrame(loop); }; id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id); }, []);
  const ups = co.upcoming;
  if (!co.on || !ups) return null;
  return <div className="rhythm" aria-live="off">
    <div className="rhythm-target" />
    {ups.map((q, i) => <span key={i} className={`rhythm-cue ${q.res || ""}`} style={{ left: `calc(50% + ${Math.max(-0.4, q.dt) * 160}px)` }}>{q.glyph}</span>)}
    <div className="rhythm-info">Série {co.combo}  |  {co.hits} / {co.cues.length}</div>
  </div>;
}

// Third-person combat feedback: hit marker on the crosshair, kill flash, shield bar, damage vignette.
function CombatHUD() {
  const hp = useStore((x) => x.hp), hurtAt = useStore((x) => x.hurtAt);
  const marker = useRef(), [, tick] = useState(0);
  useEffect(() => {
    let raf;
    const loop = () => {
      const now = performance.now(), el = marker.current;
      if (el) {
        const k = now - combat.killAt < 260, h = now - combat.hitAt < 140;
        el.className = `hitmarker ${k ? "kill" : h ? "hit" : ""}`;
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => { cancelAnimationFrame(raf); clearInterval(id); };
  }, []);
  const recent = performance.now() - hurtAt < 600;
  return <>
    <div ref={marker} className="hitmarker" aria-hidden />
    {recent && <div className="damage-vignette" aria-hidden />}
    {(hp < 100 || performance.now() - combat.lastHurt < 5000) && <div className="shield" role="meter" aria-label="Bouclier chrono" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hp)}>
      <span>BOUCLIER</span><div><i style={{ width: `${hp}%`, background: hp < 30 ? "#ef4444" : hp < 60 ? "#fbbf24" : "#22d3ee" }} /></div>
    </div>}
  </>;
}
