import { useEffect } from "react";
import { useStore } from "../state/store.js";

// Local Web Audio synthesis. No autoplay, remote audio, or licensed recordings.
export default function Soundscape() {
  const enabled = useStore((s) => s.settings.sound);
  const era = useStore((s) => s.expedition);
  useEffect(() => {
    if (!enabled) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    const context = new Audio();
    const master = context.createGain(); master.gain.value = 0.035; master.connect(context.destination);
    const notes = era === 1 ? [110, 164.81, 220] : era === 2 ? [130.81, 196, 261.63] : era === 3 ? [82.41, 123.47, 164.81] : [98, 146.83, 196];
    notes.forEach((frequency, i) => {
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.type = "sine"; oscillator.frequency.value = frequency;
      gain.gain.value = 0.17 / (i + 1); oscillator.connect(gain); gain.connect(master); oscillator.start();
    });
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const wind = context.createBufferSource(), filter = context.createBiquadFilter();
    wind.buffer = buffer; wind.loop = true; filter.type = "lowpass"; filter.frequency.value = era === 3 ? 480 : 220;
    wind.connect(filter); filter.connect(master); wind.start();
    const resume = () => context.resume().catch(() => {});
    window.addEventListener("pointerdown", resume); window.addEventListener("keydown", resume);
    resume();
    return () => { window.removeEventListener("pointerdown", resume); window.removeEventListener("keydown", resume); context.close().catch(() => {}); };
  }, [enabled, era]);
  return null;
}
