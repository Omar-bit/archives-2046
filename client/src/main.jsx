import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { useStore } from "./state/store.js";
import "./styles.css";
import { startSolo, savedCampaign } from "./net/net.js";

if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
  useStore.setState((s) => ({ settings: { ...s.settings, reducedMotion: true } }));
}
// a direct link to the world menu or to a world opens it straight away (solo, resuming any save)
if (/^\/mondes?(\/|$)/.test(location.pathname)) {
  const name = localStorage.getItem("a2046:name") || "Voyageur";
  startSolo(name, !!savedCampaign());
  useStore.setState({ expedition: null, escale: false, cinematic: null }); // RouteSync then opens /monde/<id> if asked
}
createRoot(document.getElementById("root")).render(<App />);
