// Escale: a tribute concert, July 2009. An imagined arena show in homage to Michael Jackson
// (died 25 June 2009): stage, LED screens, a crowd that jumps on the beat, and a rhythm game
// (press the arrows on the beat) to learn the moves. The music is ORIGINAL, generated live with
// WebAudio (copyrighted recordings are not bundled). Facts about the artist are real and neutral;
// no likeness and no invented quotes. Client-only.
import { unlockLetter } from "../game/letters.js";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Text, MeshReflectorMaterial, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { useStore } from "../state/store.js";
import { sfx, audioOut } from "../audio/sfx.js";
import { award, banner } from "../game/progress.js";
import { place } from "./place.js";
import { KINDS } from "../game/eraCulture.js";

const FONT = "/fonts/inter-400.woff", TITLE = "/fonts/orbitron-700.woff";
export const CO_ORIGIN = [1200, 400];
const [OX, OZ] = CO_ORIGIN;
const W = (x, z) => [OX + x, OZ + z];
export const BPM = 112;
const BEAT = 60 / BPM;
const FLOOR = [0, -6]; // dance floor in front of the stage

export const CO_FACTS = [
  { id: "thriller", kind: "culture", pos: [-14, 8], title: "Thriller (1982)",
    text: "L'album Thriller de Michael Jackson est souvent cité comme l'album le plus vendu de l'histoire. Son clip, réalisé par John Landis, a transformé le clip vidéo en véritable court-métrage." },
  { id: "moonwalk", kind: "figure", pos: [14, 8], title: "Le moonwalk à la télévision",
    text: "En 1983, lors de l'émission Motown 25, Michael Jackson exécute un moonwalk en direct : il semble avancer alors qu'il glisse en arrière. Le pas fait le tour du monde." },
  { id: "2009", kind: "mindset", pos: [-14, 18], title: "25 juin 2009",
    text: "Michael Jackson meurt à Los Angeles à 50 ans, quelques semaines avant une série de concerts prévus à Londres. L'annonce provoque une émotion mondiale et un afflux record sur Internet." },
  { id: "thisisit", kind: "culture", pos: [14, 18], title: "This Is It",
    text: "Cinquante concerts étaient programmés à l'O2 Arena de Londres à partir de juillet 2009. Ils n'ont jamais eu lieu ; les répétitions filmées sont devenues le film This Is It, sorti en octobre 2009." },
  { id: "hommage", kind: "mindset", pos: [0, 22], title: "Une cérémonie suivie dans le monde entier",
    text: "Le 7 juillet 2009, une cérémonie d'hommage a lieu au Staples Center de Los Angeles. Elle est retransmise en direct et suivie par des millions de téléspectateurs." }
];

export const co = { on: false, t0: 0, cues: [], next: 0, hits: 0, perfect: 0, combo: 0, best: 0, lastBeat: -1 };
const ARROWS = ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"];
const GLYPH = { ArrowLeft: "◀", ArrowUp: "▲", ArrowRight: "▶", ArrowDown: "▼" };
const CUES = 32;

// ── original music: drums, funky bass, chord stabs at 112 BPM, scheduled ahead ──
function startMusic() {
  const a = audioOut(); if (!a) return null;
  const { ctx, out } = a, bus = ctx.createGain(); bus.gain.value = 0.55; bus.connect(out);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate); const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const kick = (t) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.32); };
  const hiss = (t, dur, hp, vol) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = "highpass"; f.frequency.value = hp; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + 0.02); };
  const tone = (t, f, dur, type, vol, cut) => { const o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = type; o.frequency.value = f; fl.type = "lowpass"; fl.frequency.value = cut; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(fl); fl.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02); };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // F# minor groove: bass on 16ths (rests as null), stabs on the off-beats
  const BASS = [42, null, 42, 45, null, 42, 47, null, 42, null, 49, 47, null, 45, 42, null];
  const CHORDS = [[66, 69, 73], [64, 68, 71], [62, 66, 69], [64, 68, 71]];
  const start = ctx.currentTime + 0.15, s16 = BEAT / 4;
  let step = 0, timer;
  const tickSched = () => {
    while (start + step * s16 < ctx.currentTime + 0.25) {
      const t = start + step * s16, i = step % 16, bar = Math.floor(step / 16) % 4;
      if (i % 4 === 0) kick(t);
      if (i === 4 || i === 12) hiss(t, 0.18, 1200, 0.5);
      if (i % 2 === 0) hiss(t, 0.04, 7000, 0.18);
      if (BASS[i] != null) tone(t, hz(BASS[i] + (bar === 2 ? -2 : 0)), s16 * 0.9, "sawtooth", 0.35, 700);
      if (i === 2 || i === 10) CHORDS[bar].forEach((n) => tone(t, hz(n), s16 * 1.4, "square", 0.05, 2600));
      step++;
    }
  };
  timer = setInterval(tickSched, 50); tickSched();
  return { ctx, start, stop: () => { clearInterval(timer); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.2); setTimeout(() => bus.disconnect(), 800); } };
}

function objective(text) { useStore.setState({ tnObjective: text }); }

export default function Concert() {
  const music = useRef(null);
  useEffect(() => {
    Object.assign(co, { on: false, cues: [], next: 0, hits: 0, perfect: 0, combo: 0 });
    music.current = startMusic();
    const box = (cx, cz, w, d, h = Infinity) => { const [x, z] = W(cx, cz); return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h }; };
    place.colliders = [box(0, -16, 28, 6, 1.2), box(-22, 6, 2, 50), box(22, 6, 2, 50), box(0, 32, 46, 2), box(0, -20, 46, 2)];
    place.targets = (p) => {
      const ts = [];
      const add = (lx, lz, t) => { const [x, z] = W(lx, lz); ts.push({ x, z, ...t }); };
      add(0, 28, { type: "co", id: "co-exit", label: "Retour au menu des mondes", act: () => { sfx("portal"); useStore.setState({ escale: false, tnObjective: null }); } });
      if (!co.on) add(...FLOOR, { type: "co", id: "co-dance", label: "Danser en rythme (flèches du clavier)", act: startDance });
      for (const f of CO_FACTS) add(...f.pos, { type: "co", id: `co-f-${f.id}`, label: `Découvrir : ${f.title}`, act: () => openFact(f) });
      let best = null, bd = 2.6;
      for (const t of ts) { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < bd) { bd = d; best = t; } }
      return best;
    };
    const onKey = (e) => {
      if (!co.on || !ARROWS.includes(e.code)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      judge(e.code, music.current);
    };
    window.addEventListener("keydown", onKey, true);
    objective("Montez sur la piste de danse devant la scène (E) et suivez les flèches en rythme. Les piliers racontent l'histoire de l'artiste.");
    return () => { window.removeEventListener("keydown", onKey, true); music.current?.stop(); place.colliders = null; place.targets = null; useStore.setState({ tnObjective: null }); co.on = false; co.upcoming = null; };
  }, []);

  function startDance() {
    const m = music.current;
    if (!m) { useStore.getState().showToast("Activez le son (Réglages) pour danser en rythme."); return; }
    // cues every 2 beats, starting 2 bars from now, aligned on the music grid
    const now = m.ctx.currentTime, beatsSince = Math.ceil((now - m.start) / BEAT) + 8;
    co.cues = Array.from({ length: CUES }, (_, i) => ({ t: m.start + (beatsSince + i * 2) * BEAT, key: ARROWS[Math.floor(Math.random() * 4)], res: null }));
    Object.assign(co, { on: true, next: 0, hits: 0, perfect: 0, combo: 0 });
    document.exitPointerLock?.();
    objective("Appuyez sur la flèche indiquée quand elle atteint le cercle (sur le temps) !");
    sfx("whoosh");
  }
  function judge(key, m) {
    if (!m) return;
    const now = m.ctx.currentTime;
    const c = co.cues.find((q) => !q.res && Math.abs(q.t - now) < 0.32);
    if (!c) { co.combo = 0; return; }
    const err = Math.abs(c.t - now);
    if (c.key !== key) { c.res = "rate"; co.combo = 0; return; }
    c.res = err < 0.1 ? "parfait" : "bien";
    co.hits++; co.combo++; co.best = Math.max(co.best, co.combo);
    if (c.res === "parfait") co.perfect++;
    award(c.res === "parfait" ? 40 : 20, c.res === "parfait" ? "Parfait" : "Bien");
  }

  useFrame(() => {
    const m = music.current;
    if (!m) return;
    const now = m.ctx.currentTime, beat = Math.floor((now - m.start) / BEAT);
    co.beatPhase = ((now - m.start) / BEAT) % 1;
    co.lastBeat = beat;
    if (!co.on) return;
    co.cues.forEach((q) => { if (!q.res && now - q.t > 0.32) { q.res = "rate"; co.combo = 0; } });
    co.upcoming = co.cues.filter((q) => q.t - now < BEAT * 4 && q.t - now > -0.4).slice(0, 4).map((q) => ({ glyph: GLYPH[q.key], dt: q.t - now, res: q.res }));
    if (co.cues.every((q) => q.res)) {
      co.on = false; co.upcoming = null;
      const pct = Math.round(co.hits / CUES * 100);
      sfx(pct >= 80 ? "success" : "core");
      award(pct >= 80 ? 800 : 200, pct >= 80 ? "Roi de la piste" : "Danse terminée");
      unlockLetter("dance"); banner({ kicker: "CONCERT HOMMAGE", title: `${pct} % EN RYTHME`, sub: `${co.perfect} parfaits, meilleure série : ${co.best}. ${pct >= 80 ? "La foule est en délire !" : "Réessayez : E sur la piste."}`, style: "rank" }, 4500);
      objective("Rejouez sur la piste (E), ou découvrez l'histoire de l'artiste aux piliers lumineux.");
    }
  });

  return <group>
    <color attach="background" args={["#05030a"]} />
    <hemisphereLight args={["#6d28d9", "#0f0a1a", 0.7]} />
    <fog attach="fog" args={["#0a0614", 25, 70]} />
    <Arena />
    <Stage />
    <LedScreen />
    <StageRig />
    <Lasers />
    <Crowd />
    <Lights />
    <Facts />
    <Billboard position={[OX, 3.4, OZ + 28]}><Text font={FONT} fontSize={0.24} color="#fff" outlineWidth={0.02} outlineColor="#0b1020">RETOUR AU MENU  |  E</Text></Billboard>
  </group>;
}

function openFact(f) {
  document.exitPointerLock?.();
  useStore.setState({ tnFact: f });
  const s = useStore.getState(), key = `co:${f.id}`;
  if (!(s.career.culture || []).includes(key)) {
    const career = { ...s.career, culture: [...(s.career.culture || []), key] };
    useStore.setState({ career });
    try { localStorage.setItem("a2046:career:v1", JSON.stringify(career)); } catch { /* private mode */ }
    sfx("revive"); award(150, "Découverte");
  } else sfx("click");
}

// glossy black arena floor (real reflections in high quality), tiered stands, roof trusses
function Arena() {
  const high = useStore((st) => st.settings.quality !== "low");
  const seats = useRef();
  useEffect(() => {
    const m = seats.current; if (!m) return;
    const d = new THREE.Object3D(); let i = 0;
    for (const side of [-1, 1]) for (let row = 0; row < 8; row++) for (let k = 0; k < 26; k++) {
      d.position.set(OX + side * (19 + row * 0.9), 0.4 + row * 0.55, OZ - 6 + k * 1.5); d.rotation.set(0, 0, 0); d.updateMatrix(); m.setMatrixAt(i++, d.matrix);
    }
    m.count = i; m.instanceMatrix.needsUpdate = true;
  }, []);
  return <>
    <mesh key={high ? "mirror" : "plain"} rotation-x={-Math.PI / 2} position={[OX, 0, OZ + 6]} receiveShadow>
      <planeGeometry args={[46, 54]} />
      {high ? <MeshReflectorMaterial color="#0d0b14" blur={[300, 80]} resolution={512} mixBlur={1} mixStrength={3} roughness={0.35} metalness={0.6} mirror={0.7} depthScale={0.6} minDepthThreshold={0.4} maxDepthThreshold={1.2} />
        : <meshStandardMaterial color="#111018" roughness={0.35} metalness={0.5} />}
    </mesh>
    {[-1, 1].map((s) => <mesh key={s} position={[OX + s * 23, 6, OZ + 6]}><boxGeometry args={[1, 12, 54]} /><meshStandardMaterial color="#120d22" roughness={0.9} /></mesh>)}
    <mesh position={[OX, 6, OZ + 33]}><boxGeometry args={[46, 12, 1]} /><meshStandardMaterial color="#120d22" roughness={0.9} /></mesh>
    {/* stands: stepped concrete + seats */}
    {[-1, 1].map((s) => Array.from({ length: 8 }, (_, r) => <mesh key={`${s}${r}`} position={[OX + s * (19 + r * 0.9), r * 0.55 + 0.1, OZ + 13]} receiveShadow><boxGeometry args={[0.9, 0.2 + r * 1.1, 40]} /><meshStandardMaterial color="#1f1a2e" roughness={0.95} /></mesh>))}
    <instancedMesh ref={seats} args={[null, null, 2 * 8 * 26]} frustumCulled={false}><boxGeometry args={[0.5, 0.35, 0.5]} /><meshStandardMaterial color="#7c1d3f" roughness={0.8} /></instancedMesh>
    {/* LED ribbons along the stands */}
    {[-1, 1].map((s) => <mesh key={`rb${s}`} position={[OX + s * 18.4, 0.55, OZ + 13]}><boxGeometry args={[0.05, 0.12, 40]} /><meshBasicMaterial color={s > 0 ? "#22d3ee" : "#f472b6"} toneMapped={false} /></mesh>)}
    {/* roof trusses */}
    {[-8, 2, 12, 22].map((z) => <mesh key={z} position={[OX, 12.5, OZ + z]}><boxGeometry args={[46, 0.5, 0.5]} /><meshStandardMaterial color="#3f3f46" metalness={0.8} roughness={0.4} /></mesh>)}
  </>;
}

// the big screen: a live, beat-reactive equaliser drawn on a canvas
function LedScreen() {
  const { tex, draw } = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 512; c.height = 170;
    const g = c.getContext("2d"), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const bars = Array.from({ length: 32 }, () => Math.random());
    const draw = (t, pulse) => {
      const grd = g.createLinearGradient(0, 0, 512, 170); grd.addColorStop(0, "#1e1b4b"); grd.addColorStop(1, "#4c1d95");
      g.fillStyle = grd; g.fillRect(0, 0, 512, 170);
      for (let i = 0; i < 32; i++) {
        const h = (0.25 + 0.75 * Math.abs(Math.sin(t * 2.2 + i * 0.7 + bars[i] * 6))) * (0.45 + pulse * 0.55) * 120;
        g.fillStyle = `hsl(${(i * 11 + t * 40) % 360},90%,60%)`; g.fillRect(8 + i * 15.6, 160 - h, 11, h);
      }
      g.fillStyle = "rgba(255,255,255,.9)"; g.font = "bold 30px sans-serif"; g.textAlign = "center"; g.fillText("HOMMAGE  ·  1958 - 2009", 256, 40);
      tex.needsUpdate = true;
    };
    return { tex, draw };
  }, []);
  const reduced = useStore((st) => st.settings.reducedMotion);
  useFrame(({ clock }) => draw(reduced ? 0 : clock.elapsedTime, Math.max(0, 1 - (co.beatPhase ?? 0) * 3)));
  return <>
    <mesh position={[OX, 6, OZ - 19.1]}><planeGeometry args={[24, 8]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
    {/* side screens */}
    {[-1, 1].map((sd) => <mesh key={sd} position={[OX + sd * 16.5, 6.5, OZ - 17]} rotation-y={-sd * 0.35}><planeGeometry args={[6, 3.6]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>)}
  </>;
}

// lasers fanning from the stage, sweeping on the beat
function Lasers() {
  const g = useRef();
  const reduced = useStore((st) => st.settings.reducedMotion);
  useFrame(({ clock }) => {
    if (!g.current) return;
    const t = clock.elapsedTime, pulse = Math.max(0, 1 - (co.beatPhase ?? 0) * 3);
    g.current.children.forEach((l, i) => {
      if (!reduced) l.rotation.y = Math.sin(t * 0.9 + i * 0.6) * 0.7;
      l.children[0].material.opacity = 0.25 + pulse * 0.5;
    });
  });
  const cols = ["#22c55e", "#ef4444", "#22d3ee", "#22c55e", "#ef4444", "#22d3ee", "#a855f7"];
  return <group ref={g}>{cols.map((c, i) => <group key={i} position={[OX - 9 + i * 3, 2.2, OZ - 18]} rotation-x={-0.08}>
    <mesh position={[0, 0, 22]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.025, 0.025, 44, 4]} /><meshBasicMaterial color={c} transparent opacity={0.4} toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
  </group>)}</group>;
}

// stage furniture: truss frame, speaker stacks, footlights, haze
function StageRig() {
  const lights = useRef([]);
  useFrame(() => { const p = Math.max(0, 1 - (co.beatPhase ?? 0) * 3); lights.current.forEach((l, i) => l && (l.intensity = 25 + p * 60 * (i % 2 ? 0.6 : 1))); });
  const metal = <meshStandardMaterial color="#52525b" metalness={0.9} roughness={0.3} />;
  return <>
    {[-1, 1].map((s) => <mesh key={`tp${s}`} position={[OX + s * 13.5, 6, OZ - 17]}><boxGeometry args={[0.4, 12, 0.4]} />{metal}</mesh>)}
    <mesh position={[OX, 11.8, OZ - 17]}><boxGeometry args={[27.4, 0.5, 0.5]} />{metal}</mesh>
    {[-1, 1].map((s) => <group key={`sp${s}`} position={[OX + s * 11.8, 1.2, OZ - 14.5]}>
      {[0, 1, 2].map((k) => <group key={k} position={[0, 0.8 + k * 1.3, 0]}>
        <mesh castShadow><boxGeometry args={[1.6, 1.25, 1.1]} /><meshStandardMaterial color="#09090b" roughness={0.7} /></mesh>
        <mesh position={[0, 0, 0.56]}><circleGeometry args={[0.45, 24]} /><meshStandardMaterial color="#27272a" metalness={0.6} /></mesh>
      </group>)}
    </group>)}
    {Array.from({ length: 12 }, (_, i) => <mesh key={`fl${i}`} position={[OX - 13 + i * 2.36, 1.25, OZ - 13.05]}><boxGeometry args={[0.5, 0.12, 0.1]} /><meshBasicMaterial color={i % 2 ? "#fde68a" : "#f472b6"} toneMapped={false} /></mesh>)}
    {["#f472b6", "#22d3ee", "#a78bfa"].map((c, i) => <pointLight key={c} ref={(el) => (lights.current[i] = el)} position={[OX - 8 + i * 8, 7, OZ - 12]} color={c} intensity={40} distance={30} decay={1.6} />)}
    <Sparkles count={140} scale={[26, 8, 10]} position={[OX, 4, OZ - 12]} size={6} speed={0.25} opacity={0.35} color="#c4b5fd" />
  </>;
}

function Stage() {
  const screen = useRef(), floor = useRef();
  useFrame(() => {
    const p = co.beatPhase ?? 0, pulse = Math.max(0, 1 - p * 3);
    if (screen.current) screen.current.material.emissiveIntensity = 0.6 + pulse * 1.4;
    if (floor.current) floor.current.material.emissiveIntensity = 0.3 + pulse * 1.2;
  });
  const [fx, fz] = W(...FLOOR);
  return <>
    <mesh position={[OX, 0.6, OZ - 16]} receiveShadow><boxGeometry args={[28, 1.2, 6]} /><meshStandardMaterial color="#18181b" metalness={0.6} roughness={0.3} /></mesh>
    <mesh ref={screen} position={[OX, 6, OZ - 19.2]}><planeGeometry args={[24, 8]} /><meshStandardMaterial color="#1e1b4b" emissive="#7c3aed" emissiveIntensity={1} /></mesh>
    <Text font={TITLE} position={[OX, 10.9, OZ - 17]} fontSize={0.7} color="#fef3c7" outlineWidth={0.04} outlineColor="#7c3aed">HOMMAGE AU ROI DE LA POP</Text>
    {/* a single spotlight on an empty microphone stand: the artist is remembered, not imitated */}
    <group position={[OX, 1.2, OZ - 15]}>
      <mesh position={[0, 0.8, 0]}><cylinderGeometry args={[0.02, 0.02, 1.6, 6]} /><meshStandardMaterial color="#d4d4d8" metalness={1} /></mesh>
      <mesh position={[0, 1.65, 0.05]}><sphereGeometry args={[0.06, 10, 8]} /><meshStandardMaterial color="#27272a" metalness={0.8} /></mesh>
      <mesh position={[0, 0.02, 0]} rotation-x={-Math.PI / 2}><circleGeometry args={[1.6, 32]} /><meshBasicMaterial color="#fef9c3" transparent opacity={0.35} /></mesh>
      <mesh position={[0.4, 0.06, 0.3]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.3, 0.12]} /><meshStandardMaterial color="#f8fafc" /></mesh>
    </group>
    {/* light-up dance floor */}
    <mesh ref={floor} position={[fx, 0.02, fz]} rotation-x={-Math.PI / 2}><planeGeometry args={[6, 6, 6, 6]} /><meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={0.4} wireframe /></mesh>
    <Billboard position={[fx, 2.2, fz]}><Text font={FONT} fontSize={0.2} color="#fde68a" outlineWidth={0.02} outlineColor="#0b1020">PISTE DE DANSE  |  E</Text></Billboard>
  </>;
}

function Crowd() {
  const body = useRef(), head = useRef(), glow = useRef(), N = 700;
  const data = useMemo(() => Array.from({ length: N }, (_, i) => ({ x: (Math.random() - 0.5) * 34, z: 2 + Math.random() * 26, ph: Math.random(), h: 0.9 + Math.random() * 0.2, phone: Math.random() < 0.25 })), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const reduced = useStore((s) => s.settings.reducedMotion);
  useEffect(() => {
    const m = body.current; if (!m) return;
    const c = new THREE.Color(), cols = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { c.setHSL(Math.random(), 0.35 + Math.random() * 0.3, 0.25 + Math.random() * 0.25); cols.set([c.r, c.g, c.b], i * 3); }
    m.instanceColor = new THREE.InstancedBufferAttribute(cols, 3);
  }, []);
  useFrame(({ clock }) => {
    const p = co.beatPhase ?? 0, t = clock.elapsedTime;
    data.forEach((f, i) => {
      const hidden = Math.abs(f.x) < 3.5 && f.z < 10 && f.z > 2; // keep the dance floor clear
      const jump = reduced ? 0 : Math.max(0, Math.sin((p + f.ph * 0.2) * Math.PI)) * 0.35;
      const y = hidden ? -10 : jump;
      dummy.position.set(OX + f.x, y + 0.75 * f.h, OZ + f.z); dummy.scale.set(1, f.h, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); body.current.setMatrixAt(i, dummy.matrix);
      dummy.position.set(OX + f.x, y + 1.62 * f.h, OZ + f.z); dummy.scale.setScalar(1); dummy.updateMatrix(); head.current.setMatrixAt(i, dummy.matrix);
      // a raised phone (or lighter) swaying above some heads
      dummy.position.set(OX + f.x + (reduced ? 0 : Math.sin(t * 1.5 + f.ph * 6) * 0.25), f.phone && !hidden ? y + 2.25 * f.h : -10, OZ + f.z); dummy.updateMatrix(); glow.current.setMatrixAt(i, dummy.matrix);
    });
    body.current.instanceMatrix.needsUpdate = head.current.instanceMatrix.needsUpdate = glow.current.instanceMatrix.needsUpdate = true;
  });
  return <>
    <instancedMesh ref={body} args={[null, null, N]} castShadow frustumCulled={false}><capsuleGeometry args={[0.22, 0.95, 3, 8]} /><meshStandardMaterial roughness={0.85} /></instancedMesh>
    <instancedMesh ref={head} args={[null, null, N]} frustumCulled={false}><sphereGeometry args={[0.15, 10, 8]} /><meshStandardMaterial color="#8d5a3b" roughness={0.7} /></instancedMesh>
    <instancedMesh ref={glow} args={[null, null, N]} frustumCulled={false}><boxGeometry args={[0.07, 0.13, 0.02]} /><meshBasicMaterial color="#e0f2fe" toneMapped={false} /></instancedMesh>
  </>;
}

function Lights() {
  const beams = useRef([]);
  const reduced = useStore((s) => s.settings.reducedMotion);
  useFrame(({ clock }) => beams.current.forEach((b, i) => {
    if (!b) return;
    const t = clock.elapsedTime;
    if (!reduced) { b.rotation.z = Math.sin(t * 0.8 + i) * 0.5; b.rotation.x = 0.4 + Math.cos(t * 0.6 + i * 2) * 0.25; }
    b.children[0].material.opacity = 0.12 + Math.max(0, 1 - (co.beatPhase ?? 0) * 3) * 0.15;
  }));
  const cols = ["#f472b6", "#22d3ee", "#facc15", "#a78bfa", "#34d399", "#fb7185"];
  return cols.map((c, i) => <group key={c} ref={(el) => (beams.current[i] = el)} position={[OX - 12.5 + i * 5, 11, OZ - 17]}>
    <mesh position={[0, -6, 0]}><coneGeometry args={[1.8, 12, 16, 1, true]} /><meshBasicMaterial color={c} transparent opacity={0.15} depthWrite={false} side={THREE.DoubleSide} fog={false} /></mesh>
  </group>);
}

function Facts() {
  const seen = useStore((s) => s.career.culture || []);
  return CO_FACTS.map((f) => {
    const [wx, wz] = W(...f.pos), k = KINDS[f.kind], got = seen.includes(`co:${f.id}`);
    return <group key={f.id} position={[wx, 0, wz]}>
      <mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.45, 0.55, 1.2, 8]} /><meshStandardMaterial color="#27272a" metalness={0.6} roughness={0.3} /></mesh>
      <mesh position={[0, 1.25, 0]}><octahedronGeometry args={[0.22, 0]} /><meshStandardMaterial color={k.color} emissive={k.color} emissiveIntensity={got ? 0.4 : 1.8} /></mesh>
      <Billboard position={[0, 2.1, 0]}>
        <Text font={FONT} fontSize={0.15} color={k.color} outlineWidth={0.014} outlineColor="#0b1020">{k.label.toUpperCase()}{got ? "  |  DÉCOUVERT" : ""}</Text>
        <Text font={FONT} position={[0, -0.24, 0]} fontSize={0.18} color="#fff" outlineWidth={0.016} outlineColor="#0b1020" maxWidth={4} textAlign="center">{f.title}</Text>
      </Billboard>
    </group>;
  });
}
