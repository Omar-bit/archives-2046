// The phone as a chrono-device (/device?room=CODE&pid=ID, opened from the in-game QR code).
// Optional: the game never needs it. It shakes to recharge the rescue countdown, vibrates and
// flashes red during the collapse, and shows the decoder signal to its listener.
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { serverUrl } from "../net/net.js";

const SHAKE_G = 24;        // m/s², total acceleration (gravity included) that counts as a shake
const SHAKE_GAP_MS = 1000; // debounce

export default function DevicePage() {
  const params = new URLSearchParams(location.search);
  const code = (params.get("room") || "").toUpperCase();
  const pid = params.get("pid") || "";
  const [status, setStatus] = useState("connecting"); // connecting | ready | error
  const [error, setError] = useState("");
  const [me, setMe] = useState(null);
  const [st, setSt] = useState(null);
  const [sensors, setSensors] = useState("off"); // off | on | denied | none
  const [flash, setFlash] = useState(null);
  const [log, setLog] = useState("");
  const sock = useRef(null), offset = useRef(0), lastShake = useRef(0);
  const [, tick] = useState(0);

  useEffect(() => {
    const s = io(serverUrl(), { transports: ["websocket"], timeout: 5000 });
    sock.current = s;
    s.on("connect", () => s.emit("device:join", { code, pid }, (res) => {
      if (!res?.ok) { setStatus("error"); setError(res?.error || "Connexion refusée."); return; }
      setMe(res); setStatus("ready");
    }));
    s.on("connect_error", () => { setStatus("error"); setError("Serveur injoignable."); });
    s.on("device:state", (state) => { offset.current = state.serverNow - Date.now(); setSt(state); });
    s.on("device:command", (c) => {
      if (c.vibrate) navigator.vibrate?.(c.vibrate);
      setFlash(c.kind);
      setTimeout(() => setFlash(null), c.kind === "alert" ? 2500 : 700);
    });
    const id = setInterval(() => tick((x) => x + 1), 500);
    return () => { clearInterval(id); s.disconnect(); };
  }, [code, pid]);

  const shake = (source) => {
    const now = Date.now();
    if (now - lastShake.current < SHAKE_GAP_MS) return;
    lastShake.current = now;
    sock.current?.emit("device:sensor", { kind: "shake" });
    navigator.vibrate?.(60);
    setLog(source === "button" ? "Impulsion envoyée." : "Secousse détectée : impulsion envoyée.");
  };

  async function enableSensors() {
    try {
      // iOS asks for permission; other browsers just deliver events
      const perm = await window.DeviceMotionEvent?.requestPermission?.();
      if (perm && perm !== "granted") return setSensors("denied");
      if (!("DeviceMotionEvent" in window)) return setSensors("none");
      window.addEventListener("devicemotion", (e) => {
        const a = e.accelerationIncludingGravity;
        if (!a) return;
        if (Math.hypot(a.x || 0, a.y || 0, a.z || 0) > SHAKE_G) shake("sensor");
      });
      setSensors("on");
    } catch { setSensors("denied"); }
  }

  const rescueLeft = st?.rescue ? Math.max(0, Math.ceil((st.rescue.deadline - (Date.now() + offset.current)) / 1000)) : null;
  const alert = flash === "alert" || st?.phase === "COLLAPSE";

  return (
    <main className={`device ${alert ? "device-alert" : ""} ${flash === "pulse" ? "device-pulse" : ""}`} style={{ "--c": me?.color || "#38bdf8" }}>
      <p className="kicker">Les Archives de 2046</p>
      <h1>Chrono-dispositif</h1>
      {status === "connecting" && <p role="status">Connexion à la partie {code}…</p>}
      {status === "error" && <p role="alert" className="danger">{error}</p>}
      {status === "ready" && (
        <>
          <p role="status">Relié à <b>{me.name}</b> · partie <b>{code}</b></p>
          <section className="device-card" aria-live="polite">
            <h2>{st?.ending ? "2046 atteint" : st?.phase === "COLLAPSE" ? "ALERTE : 2033" : st?.phase === "RESCUE" ? "Sauvetage" : "Le passé"}</h2>
            {st?.rescue ? (
              <>
                <p className="device-timer">{rescueLeft} s</p>
                <p>Éclats sauvés : {st.rescue.shards} / 4 · recharges restantes : {st.rescue.left}</p>
                <p>Secouez le téléphone pour gagner 10 secondes.</p>
              </>
            ) : (
              <p>Gardez le dispositif en main. Il vibrera aux moments clés.</p>
            )}
            {st?.clue && (
              <div className="device-clue">
                <h3>Signal LIGO capté</h3>
                <ol>{st.clue.map((c, i) => <li key={i}>{c}</li>)}</ol>
                <p>Dictez-le à vos coéquipiers.</p>
              </div>
            )}
          </section>
          {sensors === "off" && <button className="primary" onClick={enableSensors}>Activer le chrono-dispositif</button>}
          {sensors === "on" && <p className="muted">Capteurs de mouvement actifs.</p>}
          {sensors === "denied" && <p className="danger">Capteurs refusés. Utilisez le bouton ci-dessous.</p>}
          {sensors === "none" && <p className="muted">Pas de capteur de mouvement : utilisez le bouton ci-dessous.</p>}
          <button onClick={() => shake("button")} disabled={!st?.rescue || st.rescue.left <= 0}>Envoyer une impulsion (+10 s)</button>
          {log && <p className="muted" role="status">{log}</p>}
        </>
      )}
    </main>
  );
}
