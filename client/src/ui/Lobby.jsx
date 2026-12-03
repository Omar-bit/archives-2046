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
          Vous revenez de 2046, mais vos souvenirs s'effacent. Traversez quarante ans de réussites humaines,
          rencontrez les témoins de chaque époque, vivez leurs missions… et reconstruisez un futur commun.
        </p>

        <label htmlFor="name">Votre nom</label>
        <input id="name" value={name} maxLength={16} placeholder="Nuitudiant" onChange={(e) => setName(e.target.value)} />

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
