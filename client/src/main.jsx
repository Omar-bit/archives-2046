import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { useStore } from "./state/store.js";
import "./styles.css";

if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
  useStore.setState((s) => ({ settings: { ...s.settings, reducedMotion: true } }));
}
createRoot(document.getElementById("root")).render(<App />);
