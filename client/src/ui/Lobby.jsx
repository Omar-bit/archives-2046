import { useState } from "react";
import { useStore } from "../state/store.js";
import { startOnline, startSolo, savedCampaign } from "../net/net.js";

export default function Lobby() {
  const [name, setName] = useState(() => localStorage.getItem("a2046:name") || "");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saved = savedCampaign();
  const reduced = useStore((s) => s.settings.reducedMotion);
  const style = useStore((s) => s.settings.playStyle);
  const bigText = useStore((s) => s.settings.bigText);
  const voice = useStore((s) => s.settings.voice);
  const finalName = () => {
    const n = name.trim().slice(0, 16) || `Nuitudiant-${Math.floor(Math.random() * 900 + 100)}`;
    localStorage.setItem("a2046:name", n);
    return n;
  };
  const online = async (withCode) => {
    setBusy(true); setError("");
    try { await startOnline(finalName(), withCode ? code.trim().toUpperCase() : null); }
    catch (e) { setError(`${e.message}. Vous pouvez jouer en solo.`); }
    finally { setBusy(false); }
  };

  return (
    <main className="lobby">
      <div className="lobby-card panel">
        <p className="kicker">Nuit de l'Info 2026 · 20ᵉ édition</p>
        <h1>Les Archives<br /><span>de 2046</span></h1>
        <p className="pitch">
          Vous revenez de 2046, mais vos souvenirs s'effacent. Les Archives gardent vingt ans d'histoire,
          de 2006 à 2026 : science, innovations, politique, pandémie, sport, musique. Revivez-les…
          puis, de 2027 à 2046, à vous de sauver le monde.
        </p>

        <label htmlFor="name">Votre nom</label>
        <input id="name" value={name} maxLength={16} placeholder="Nuitudiant" onChange={(e) => setName(e.target.value)} />

        <fieldset className="play-style">
          <legend>Pour qui ? Choisissez votre façon de jouer</legend>
          {[["calm", "Découverte", "Enfants, grands-parents, première fois : aucun danger, plus de temps, textes lus à voix haute"],
            ["adventure", "Aventure", "L'expérience complète : énigmes, drones, chrono"],
            ["challenge", "Défi", "Drones agressifs, combos plus courts, pour les joueurs aguerris"]].map(([id, label, desc]) => (
            <label key={id} className={`style-card ${style === id ? "on" : ""}`}>
              <input type="radio" name="style" value={id} checked={style === id}
                onChange={() => useStore.setState((s) => ({ settings: { ...s.settings, playStyle: id, voice: id === "calm" ? true : s.settings.voice, bigText: id === "calm" ? true : s.settings.bigText } }))} />
              <b>{label}</b><span>{desc}</span>
            </label>
          ))}
        </fieldset>
        <div className="lobby-options">
          <label className="toggle"><input type="checkbox" checked={bigText} onChange={(e) => useStore.setState((s) => ({ settings: { ...s.settings, bigText: e.target.checked } }))} /> Grands textes</label>
          <label className="toggle"><input type="checkbox" checked={voice} onChange={(e) => useStore.setState((s) => ({ settings: { ...s.settings, voice: e.target.checked } }))} /> Lire les dialogues à voix haute</label>
        </div>

        <div className="actions">
          {saved && <button className="primary" onClick={() => startSolo(finalName(), true)}>Reprendre mon expédition</button>}
          <button className="primary" onClick={() => startSolo(finalName())}>▶ Jouer en solo</button>
          <button disabled={busy} onClick={() => online(false)}>Créer une partie</button>
        </div>
        <form className="join" onSubmit={(e) => { e.preventDefault(); if (code.trim().length === 4) online(true); }}>
          <label htmlFor="code" className="sr-only">Code de la partie</label>
          <input id="code" value={code} maxLength={4} placeholder="CODE" onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <button disabled={busy || code.trim().length !== 4}>Rejoindre</button>
        </form>
        {error && <p className="error" role="alert">{error}</p>}

        <div className="lobby-footer">
          <button className="link" onClick={() => useStore.setState({ screen: "visit" })}>♿ Visite accessible (version texte)</button>
          <label className="toggle">
            <input type="checkbox" checked={reduced}
              onChange={(e) => useStore.setState((s) => ({ settings: { ...s.settings, reducedMotion: e.target.checked } }))} />
            Réduire les animations
          </label>
        </div>
      </div>
    </main>
  );
}
