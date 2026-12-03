// Procedural sound engine (Web Audio, no recordings, nothing downloaded). One shared context,
// unlocked on the first key/click. sfx(name, { vol, x, z }) plays a one-shot; positional sounds
// fade with distance from the listener. Ambience follows the place and the story phase.
import { useStore } from "../state/store.js";

let ctx = null, master = null, sfxBus = null, ambBus = null, reverb = null, noiseBuf = null;
let listener = { x: 0, z: 0 };
export const setListener = (x, z) => { listener.x = x; listener.z = z; };

const enabled = () => useStore.getState().settings.sound !== false;

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.55;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 6;
  master.connect(comp); comp.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  ambBus = ctx.createGain(); ambBus.gain.value = 0.5; ambBus.connect(master);
  // generated hall reverb (museum acoustics)
  reverb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  reverb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.28;
  reverb.connect(wet); wet.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const n = noiseBuf.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  return ctx;
}

// for generated music: the shared context and master bus (null if audio is off or unsupported)
export function audioOut() { if (!enabled()) return null; const c = init(); return c ? { ctx: c, out: master } : null; }

export function unlockAudio() {
  if (!enabled()) return;
  const c = init();
  if (c?.state === "suspended") c.resume().catch(() => {});
}
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", unlockAudio);
  window.addEventListener("keydown", unlockAudio);
}

// ── building blocks ──
function out(vol, x, z, wetAmt = 0.4) {
  const g = ctx.createGain();
  let v = vol;
  if (x != null) v *= Math.max(0, 1 - Math.hypot(x - listener.x, z - listener.z) / 30);
  g.gain.value = v;
  if (x != null && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.8, Math.min(0.8, (x - listener.x) / 12));
    g.connect(p); p.connect(sfxBus);
  } else g.connect(sfxBus);
  if (wetAmt > 0) { const w = ctx.createGain(); w.gain.value = wetAmt; g.connect(w); w.connect(reverb); }
  return g;
}

function tone(dest, { type = "sine", f0, f1 = f0, t = 0, dur = 0.2, a = 0.005, peak = 1, curve = "exp" }) {
  const now = ctx.currentTime + t;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, now);
  if (f1 !== f0) curve === "exp" ? o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), now + dur) : o.frequency.linearRampToValueAtTime(f1, now + dur);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(peak, now + a);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g); g.connect(dest);
  o.start(now); o.stop(now + dur + 0.05);
}

function noise(dest, { t = 0, dur = 0.2, type = "lowpass", f0 = 800, f1 = f0, q = 1, peak = 1, a = 0.003 }) {
  const now = ctx.currentTime + t;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, now);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(peak, now + a);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(now, Math.random() * 0.5); s.stop(now + dur + 0.05);
}

const SOUNDS = {
  fire(d) {
    tone(d, { type: "sawtooth", f0: 2400, f1: 260, dur: 0.18, peak: 0.25 });
    tone(d, { type: "square", f0: 1200, f1: 90, dur: 0.12, peak: 0.12 });
    noise(d, { type: "highpass", f0: 3000, dur: 0.08, peak: 0.35 });
  },
  hit(d) {
    [880, 1320, 1760].forEach((f, i) => tone(d, { f0: f, f1: f * 1.02, t: i * 0.02, dur: 0.6, peak: 0.25 / (i + 1) }));
    noise(d, { type: "bandpass", f0: 5000, f1: 9000, q: 4, dur: 0.25, peak: 0.25 });
  },
  revive(d) {
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(d, { type: "triangle", f0: f, t: i * 0.07, dur: 0.7, peak: 0.22 }));
    noise(d, { type: "highpass", f0: 6000, f1: 12000, dur: 0.9, peak: 0.08, a: 0.2 });
  },
  wrong(d) {
    tone(d, { type: "square", f0: 180, f1: 120, dur: 0.35, peak: 0.18 });
    tone(d, { type: "square", f0: 190, f1: 125, t: 0.02, dur: 0.35, peak: 0.12 });
  },
  success(d) {
    [392, 523, 659].forEach((f, i) => tone(d, { type: "triangle", f0: f, t: i * 0.09, dur: 0.5, peak: 0.25 }));
  },
  click(d) { tone(d, { type: "square", f0: 1400, f1: 900, dur: 0.04, peak: 0.12 }); },
  step(d, o) {
    const p = o.pitch || 1;
    noise(d, { type: "lowpass", f0: 900 * p, f1: 200, dur: 0.09, peak: 0.35 });
    tone(d, { f0: 90 * p, f1: 50, dur: 0.07, peak: 0.25 });
  },
  jump(d) { noise(d, { type: "bandpass", f0: 400, f1: 1800, q: 1.5, dur: 0.25, peak: 0.25, a: 0.03 }); tone(d, { type: "sine", f0: 160, f1: 320, dur: 0.15, peak: 0.12 }); },
  land(d, o) {
    const k = Math.min(1, o.force || 0.5);
    tone(d, { f0: 120, f1: 40, dur: 0.22, peak: 0.5 * k });
    noise(d, { type: "lowpass", f0: 1200, f1: 150, dur: 0.18, peak: 0.45 * k });
  },
  thud(d, o) {
    const k = Math.min(1, o.force || 0.5);
    tone(d, { type: "triangle", f0: 140 + Math.random() * 80, f1: 50, dur: 0.16, peak: 0.4 * k });
    noise(d, { type: "bandpass", f0: 700 + Math.random() * 600, q: 2, dur: 0.1, peak: 0.35 * k });
  },
  door(d) {
    noise(d, { type: "lowpass", f0: 300, f1: 900, dur: 1.4, peak: 0.35, a: 0.2 });
    tone(d, { type: "sawtooth", f0: 55, f1: 70, dur: 1.4, peak: 0.12, a: 0.2 });
    tone(d, { f0: 880, t: 1.2, dur: 0.4, peak: 0.12 });
  },
  core(d) {
    tone(d, { f0: 70, f1: 35, dur: 2.2, peak: 0.8 });
    noise(d, { type: "lowpass", f0: 2400, f1: 80, dur: 1.6, peak: 0.5 });
    [261.6, 329.6, 392, 523.3, 659.3].forEach((f, i) => tone(d, { type: "triangle", f0: f, t: 0.3 + i * 0.12, dur: 2.5, peak: 0.16, a: 0.08 }));
  },
  impact(d) { // cinematic title hit
    tone(d, { f0: 60, f1: 30, dur: 1.6, peak: 0.9 });
    noise(d, { type: "lowpass", f0: 3000, f1: 60, dur: 1.2, peak: 0.6 });
    tone(d, { type: "sawtooth", f0: 110, f1: 55, dur: 1.2, peak: 0.15 });
  },
  whoosh(d) { noise(d, { type: "bandpass", f0: 200, f1: 3000, q: 0.8, dur: 1.1, peak: 0.4, a: 0.5 }); },
  alarm(d) {
    for (let i = 0; i < 4; i++) {
      tone(d, { type: "sawtooth", f0: 520, f1: 880, t: i * 0.7, dur: 0.35, peak: 0.2, curve: "lin" });
      tone(d, { type: "sawtooth", f0: 880, f1: 520, t: i * 0.7 + 0.35, dur: 0.35, peak: 0.2, curve: "lin" });
    }
  },
  glitch(d) {
    for (let i = 0; i < 8; i++) tone(d, { type: "square", f0: 200 + Math.random() * 2000, t: i * 0.05, dur: 0.04, peak: 0.15 });
    noise(d, { type: "highpass", f0: 2000, dur: 0.4, peak: 0.2 });
  },
  droneShot(d) { tone(d, { type: "sawtooth", f0: 900, f1: 200, dur: 0.3, peak: 0.25 }); tone(d, { type: "square", f0: 450, f1: 100, dur: 0.3, peak: 0.1 }); },
  explode(d) {
    tone(d, { f0: 90, f1: 30, dur: 0.9, peak: 0.8 });
    noise(d, { type: "lowpass", f0: 4000, f1: 100, dur: 0.9, peak: 0.8 });
    for (let i = 0; i < 6; i++) noise(d, { type: "bandpass", f0: 2000 + Math.random() * 4000, q: 6, t: 0.1 + Math.random() * 0.4, dur: 0.06, peak: 0.3 });
  },
  hurt(d) {
    tone(d, { type: "square", f0: 160, f1: 60, dur: 0.3, peak: 0.35 });
    noise(d, { type: "lowpass", f0: 1500, f1: 200, dur: 0.3, peak: 0.5 });
  },
  pickup(d) { [988, 1319, 1976].forEach((f, i) => tone(d, { type: "triangle", f0: f, t: i * 0.05, dur: 0.35, peak: 0.2 })); },
  portal(d) {
    noise(d, { type: "bandpass", f0: 100, f1: 5000, q: 1, dur: 1.4, peak: 0.5, a: 0.6 });
    tone(d, { type: "sine", f0: 110, f1: 880, dur: 1.4, peak: 0.25, a: 0.4 });
  },
  tick(d) { tone(d, { type: "square", f0: 2200, dur: 0.02, peak: 0.08 }); },
  lever(d) { tone(d, { type: "square", f0: 300, f1: 150, dur: 0.08, peak: 0.2 }); noise(d, { type: "bandpass", f0: 2500, q: 3, dur: 0.06, peak: 0.25 }); }
};

export function sfx(name, o = {}) {
  if (!enabled()) return;
  const c = init();
  if (!c || c.state !== "running" || !SOUNDS[name]) return;
  SOUNDS[name](out(o.vol ?? 1, o.x, o.z, o.wet ?? 0.35), o);
}

// ── ambience: a slow pad + air, retuned per place/phase ──
let amb = null;
export function setAmbience(kind) {
  if (!enabled()) { stopAmbience(); return; }
  const c = init();
  if (!c) return;
  if (amb?.kind === kind) return;
  stopAmbience();
  const CHORDS = {
    museum: [[65.4, 98, 130.8, 196], 600], collapse: [[55, 58.3, 82.4, 110], 1400], rescue: [[61.7, 92.5, 123.5, 185], 900],
    hall: [[87.3, 130.8, 174.6, 261.6, 329.6], 900], era0: [[98, 146.8, 196, 293.7], 500], era1: [[110, 164.8, 220, 329.6], 350],
    era2: [[130.8, 196, 261.6, 392], 700], era3: [[82.4, 123.5, 164.8, 246.9], 450]
  };
  const [notes, air] = CHORDS[kind] || CHORDS.museum;
  const g = c.createGain(); g.gain.value = 0; g.connect(ambBus);
  g.gain.linearRampToValueAtTime(1, c.currentTime + 2.5);
  const nodes = [];
  notes.forEach((f, i) => {
    const o = c.createOscillator(), og = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = i === 0 ? "sine" : "triangle"; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 12;
    og.gain.value = 0.05 / (1 + i * 0.6);
    lfo.frequency.value = 0.05 + Math.random() * 0.1; lg.gain.value = og.gain.value * 0.7;
    lfo.connect(lg); lg.connect(og.gain);
    o.connect(og); og.connect(g);
    const w = c.createGain(); w.gain.value = 0.6; og.connect(w); w.connect(reverb);
    o.start(); lfo.start(); nodes.push(o, lfo);
  });
  const s = c.createBufferSource(), f = c.createBiquadFilter(), ng = c.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = "lowpass"; f.frequency.value = air; ng.gain.value = 0.05;
  s.connect(f); f.connect(ng); ng.connect(g); s.start(); nodes.push(s);
  if (kind === "collapse") { // pulsing alarm bed
    const o = c.createOscillator(), og = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = "sawtooth"; o.frequency.value = 220; og.gain.value = 0.02; lfo.frequency.value = 1.4; lg.gain.value = 0.02;
    lfo.connect(lg); lg.connect(og.gain); o.connect(og); og.connect(g); o.start(); lfo.start(); nodes.push(o, lfo);
  }
  amb = { kind, g, nodes };
}

export function stopAmbience() {
  if (!amb || !ctx) return;
  const { g, nodes } = amb;
  g.gain.cancelScheduledValues(ctx.currentTime);
  g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
  g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
  setTimeout(() => nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } }), 1400);
  amb = null;
}
