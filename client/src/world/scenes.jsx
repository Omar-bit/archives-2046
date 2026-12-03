// Live scenes: when a memory is revived (or you walk up to a revived one), its event plays out
// in front of the pedestal. All procedural (offline, no assets). Each scene is driven by a
// shared clock `time.t` (seconds since start); SCENE_LENGTH seconds long.
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export const SCENE_LENGTH = 9;

// helpers ───────────────────────────────────────────────
const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const seg = (t, a, b) => clamp01((t - a) / (b - a));
const ease = (x) => x * x * (3 - 2 * x);
const glow = (c, i = 1.8, extra = {}) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, toneMapped: false, ...extra });
const solid = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.4, roughness: 0.45, ...extra });
const useMats = (fn) => useMemo(fn, []);
const useTick = (time, fn) => useFrame(() => fn(time.t));
const ring = (n, r, y = 0, phase = 0) => Array.from({ length: n }, (_, i) => {
  const a = phase + (i / n) * Math.PI * 2;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
const sphere = (n, r) => Array.from({ length: n }, (_, i) => { // fibonacci sphere
  const y = 1 - (i / (n - 1)) * 2, rr = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [Math.cos(a) * rr * r, y * r, Math.sin(a) * rr * r];
});
const setScale = (o, s) => o && o.scale.setScalar(Math.max(0.0001, s));

// 2007 — the smartphone: rises, lights up, apps appear, then connects people around it
function Smartphone({ time }) {
  const phone = useRef(), screen = useRef(), apps = useRef([]), links = useRef([]), people = useRef([]);
  const m = useMats(() => ({ body: solid("#111827", { metalness: 0.8 }), screen: glow("#38bdf8", 0.2), app: glow("#f8fafc", 1.2), link: glow("#38bdf8", 1.5), person: glow("#fbbf24", 1.2) }));
  const pts = useMemo(() => ring(10, 2.4, 1.2), []);
  useTick(time, (t) => {
    phone.current.position.y = 0.6 + ease(seg(t, 0, 1.4)) * 1.6;
    phone.current.rotation.y = (1 - ease(seg(t, 0, 1.4))) * Math.PI;
    m.screen.emissiveIntensity = 0.2 + seg(t, 1.4, 1.9) * 1.4;
    apps.current.forEach((a, i) => setScale(a, ease(seg(t, 2 + i * 0.1, 2.4 + i * 0.1))));
    links.current.forEach((l, i) => { if (l) l.scale.y = Math.max(0.0001, ease(seg(t, 4 + i * 0.12, 4.8 + i * 0.12))); });
    people.current.forEach((p, i) => setScale(p, ease(seg(t, 4.6 + i * 0.12, 5 + i * 0.12))));
  });
  return (
    <group>
      <group ref={phone}>
        <mesh material={m.body}><boxGeometry args={[0.9, 1.7, 0.1]} /></mesh>
        <mesh ref={screen} position={[0, 0, 0.055]} material={m.screen}><planeGeometry args={[0.8, 1.5]} /></mesh>
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} ref={(el) => (apps.current[i] = el)} position={[-0.27 + (i % 3) * 0.27, 0.5 - Math.floor(i / 3) * 0.3, 0.07]} material={m.app}>
            <boxGeometry args={[0.16, 0.16, 0.02]} />
          </mesh>
        ))}
      </group>
      {pts.map((p, i) => {
        const a = Math.atan2(p[2], p[0]);
        return (
          <group key={i}>
            <group position={[0, 2.2, 0]} rotation={[0, -a, -Math.PI / 2 + 0.35]}>
              <mesh ref={(el) => (links.current[i] = el)} position={[0, 0, 0]} material={m.link}><cylinderGeometry args={[0.015, 0.015, 2.5, 4]} /></mesh>
            </group>
            <mesh ref={(el) => (people.current[i] = el)} position={p} material={m.person}><capsuleGeometry args={[0.12, 0.3, 4, 8]} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

// 2012 — Higgs: two beams circle the LHC ring, collide, particle tracks burst out, a boson appears
function Higgs({ time }) {
  const a = useRef(), b = useRef(), flash = useRef(), tracks = useRef(), boson = useRef();
  const m = useMats(() => ({ ring: glow("#60a5fa", 0.6), p: glow("#f8fafc", 3), track: glow("#f472b6", 2), boson: glow("#fbbf24", 2.5), flash: glow("#ffffff", 4, { transparent: true }) }));
  const dirs = useMemo(() => sphere(28, 1), []);
  useTick(time, (t) => {
    const ang = t < 3 ? t * t * 1.6 : 0;
    const r = 1.8 * (1 - ease(seg(t, 2.4, 3)));
    a.current.position.set(Math.cos(ang) * r, 2, Math.sin(ang) * r);
    b.current.position.set(Math.cos(-ang + Math.PI) * r, 2, Math.sin(-ang + Math.PI) * r);
    a.current.visible = b.current.visible = t < 3.05;
    setScale(flash.current, seg(t, 3, 3.3) * (1 - seg(t, 3.3, 4.2)) * 1.2);
    tracks.current.scale.setScalar(Math.max(0.0001, ease(seg(t, 3.05, 4.6)) * 2.2));
    m.track.opacity = 1;
    setScale(boson.current, ease(seg(t, 4.8, 5.6)) * (0.32 + Math.sin(t * 6) * 0.03));
  });
  return (
    <group>
      <mesh position={[0, 2, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.ring}><torusGeometry args={[1.8, 0.04, 8, 64]} /></mesh>
      <mesh ref={a} material={m.p}><sphereGeometry args={[0.09, 10, 8]} /></mesh>
      <mesh ref={b} material={m.p}><sphereGeometry args={[0.09, 10, 8]} /></mesh>
      <mesh ref={flash} position={[0, 2, 0]} material={m.flash}><icosahedronGeometry args={[1, 2]} /></mesh>
      <group ref={tracks} position={[0, 2, 0]}>
        {dirs.map((d, i) => {
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d));
          return <mesh key={i} quaternion={q} position={d.map((v) => v * 0.5)} material={m.track}><cylinderGeometry args={[0.01, 0.01, 1, 3]} /></mesh>;
        })}
      </group>
      <mesh ref={boson} position={[0, 2, 0]} material={m.boson}><icosahedronGeometry args={[1, 1]} /></mesh>
    </group>
  );
}

// 2012 — CRISPR: scissors cut a segment of DNA, which is replaced by a corrected one
function Crispr({ time }) {
  const cut = useRef(), fresh = useRef(), sL = useRef(), sR = useRef();
  const m = useMats(() => ({ a: glow("#38bdf8", 1), b: glow("#a78bfa", 1), bad: glow("#ef4444", 1.4), good: glow("#34d399", 2), steel: solid("#e2e8f0", { metalness: 0.9, roughness: 0.2 }) }));
  const pairs = useMemo(() => Array.from({ length: 18 }, (_, i) => ({ y: 0.7 + i * 0.16, a: i * 0.5 })), []);
  const helix = (from, to, mat) => pairs.slice(from, to).map((p, i) => (
    <group key={i} position={[0, p.y, 0]} rotation={[0, p.a, 0]}>
      <mesh position={[0.32, 0, 0]} material={mat || m.a}><sphereGeometry args={[0.07, 8, 6]} /></mesh>
      <mesh position={[-0.32, 0, 0]} material={mat || m.b}><sphereGeometry args={[0.07, 8, 6]} /></mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} material={mat || m.a}><cylinderGeometry args={[0.015, 0.015, 0.64, 4]} /></mesh>
    </group>
  ));
  useTick(time, (t) => {
    const close = ease(seg(t, 2.6, 3.1));
    const approach = ease(seg(t, 0.8, 2.6)) * (1 - seg(t, 3.4, 4));
    sL.current.parent.position.x = 2.2 - approach * 1.7;
    sL.current.rotation.z = 0.5 - close * 0.5; sR.current.rotation.z = -0.5 + close * 0.5;
    cut.current.position.x = -ease(seg(t, 3.4, 4.6)) * 3;
    cut.current.visible = t < 4.6;
    fresh.current.position.x = 3 * (1 - ease(seg(t, 5, 6.5)));
    fresh.current.visible = t > 5;
  });
  return (
    <group>
      {helix(0, 7)}
      <group ref={cut}>{helix(7, 11, m.bad)}</group>
      <group ref={fresh}>{helix(7, 11, m.good)}</group>
      {helix(11, 18)}
      <group position={[2.2, pairs[9].y, 0]}>
        <mesh ref={sL} material={m.steel} position={[0, 0.06, 0]}><boxGeometry args={[0.9, 0.06, 0.06]} /></mesh>
        <mesh ref={sR} material={m.steel} position={[0, -0.06, 0]}><boxGeometry args={[0.9, 0.06, 0.06]} /></mesh>
      </group>
    </group>
  );
}

// 2014 — Philae lands on comet 67P after a long descent, bounces, and settles
function Philae({ time }) {
  const comet = useRef(), lander = useRef(), dust = useRef([]);
  const m = useMats(() => ({ rock: solid("#57534e", { flatShading: true, roughness: 1 }), lander: solid("#cbd5e1", { metalness: 0.8 }), panel: glow("#1d4ed8", 0.6), dust: glow("#d6d3d1", 0.5, { transparent: true }) }));
  const puffs = useMemo(() => ring(8, 0.3, 0, 0.4), []);
  useTick(time, (t) => {
    comet.current.rotation.y = t * 0.15;
    const d = ease(seg(t, 0.5, 4.2));
    const bounce = t > 4.2 && t < 6 ? Math.sin(seg(t, 4.2, 6) * Math.PI) * 0.6 : 0;
    lander.current.position.set(2.4 * (1 - d), 2.72 + 2.6 * (1 - d) + bounce, 0);
    lander.current.rotation.z = (1 - d) * 0.8;
    dust.current.forEach((p, i) => {
      const k = seg(t, 4.2, 5.5) + seg(t, 6, 7);
      if (!p) return;
      p.position.set(puffs[i][0] * (1 + k * 3), 2.7 + k * 0.3, puffs[i][2] * (1 + k * 3));
      setScale(p, k > 0 && k < 1.99 ? 0.12 * (1 - (k % 1)) : 0);
    });
  });
  return (
    <group>
      <mesh ref={comet} position={[0, 1.7, 0]} material={m.rock} scale={[1.1, 0.95, 0.9]}><dodecahedronGeometry args={[1, 1]} /></mesh>
      <group ref={lander}>
        <mesh material={m.lander}><boxGeometry args={[0.4, 0.3, 0.4]} /></mesh>
        <mesh position={[0, 0.16, 0]} material={m.panel}><boxGeometry args={[0.42, 0.02, 0.42]} /></mesh>
        {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <mesh key={`${sx}${sz}`} position={[sx * 0.22, -0.25, sz * 0.22]} rotation={[sz * 0.4, 0, -sx * 0.4]} material={m.lander}><cylinderGeometry args={[0.015, 0.015, 0.35]} /></mesh>))}
      </group>
      {puffs.map((_, i) => <mesh key={i} ref={(el) => (dust.current[i] = el)} material={m.dust}><sphereGeometry args={[1, 6, 5]} /></mesh>)}
    </group>
  );
}

// 2015 — Paris Agreement: delegations light up across the globe, then a ring of agreement forms
function Paris({ time }) {
  const globe = useRef(), dots = useRef([]), band = useRef();
  const m = useMats(() => ({ globe: solid("#0c4a6e", { emissive: "#0369a1", emissiveIntensity: 0.3 }), off: solid("#334155"), on: glow("#34d399", 2), band: glow("#34d399", 2) }));
  const pts = useMemo(() => sphere(64, 1.05), []);
  useTick(time, (t) => {
    globe.current.rotation.y = t * 0.3;
    dots.current.forEach((d, i) => d && (d.material = t > 1 + (i / pts.length) * 4 ? m.on : m.off));
    setScale(band.current, ease(seg(t, 5.4, 6.4)));
  });
  return (
    <group position={[0, 2, 0]}>
      <group ref={globe}>
        <mesh material={m.globe}><sphereGeometry args={[1, 32, 20]} /></mesh>
        {pts.map((p, i) => <mesh key={i} ref={(el) => (dots.current[i] = el)} position={p} material={m.off}><sphereGeometry args={[0.04, 6, 4]} /></mesh>)}
      </group>
      <mesh ref={band} rotation={[Math.PI / 2.2, 0, 0]} material={m.band}><torusGeometry args={[1.45, 0.03, 8, 80]} /></mesh>
    </group>
  );
}

// 2015 — Gravitational waves: two black holes spiral in and merge; space-time ripples outward
function Waves({ time }) {
  const a = useRef(), b = useRef(), rings = useRef([]);
  const m = useMats(() => ({ hole: solid("#000000", { roughness: 1 }), rim: glow("#a78bfa", 2.5), wave: glow("#a78bfa", 1.4, { transparent: true }) }));
  useTick(time, (t) => {
    const k = seg(t, 0, 4.4);
    const r = 1.3 * (1 - ease(k));
    const ang = k * k * 40;
    a.current.position.set(Math.cos(ang) * r, 2, Math.sin(ang) * r);
    b.current.position.set(-Math.cos(ang) * r, 2, -Math.sin(ang) * r);
    b.current.visible = t < 4.4;
    setScale(a.current, t < 4.4 ? 1 : 1.35);
    rings.current.forEach((ri, i) => {
      if (!ri) return;
      const p = ((t * (t > 4.4 ? 0.9 : 0.5) + i / 6) % 1);
      const sc = 0.3 + p * 2.8;
      ri.scale.set(sc, sc, 1);
      ri.material.opacity = (1 - p) * (t > 4.4 ? 1 : 0.45);
    });
  });
  const BH = (ref) => (
    <group ref={ref}>
      <mesh material={m.hole}><sphereGeometry args={[0.28, 16, 12]} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={m.rim}><torusGeometry args={[0.34, 0.025, 6, 32]} /></mesh>
    </group>
  );
  return (
    <group>
      {BH(a)}{BH(b)}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} ref={(el) => (rings.current[i] = el)} position={[0, 2, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.wave.clone()}>
          <torusGeometry args={[1, 0.006, 4, 64]} />
        </mesh>
      ))}
    </group>
  );
}

// 2019 — First image of a black hole: 8 telescopes around the Earth combine into one image
function BlackHole({ time }) {
  const dishes = useRef([]), beams = useRef([]), img = useRef();
  const m = useMats(() => ({ dish: solid("#cbd5e1", { metalness: 0.8 }), dishOn: glow("#fbbf24", 1.6), beam: glow("#fbbf24", 1.6), ring: glow("#f97316", 3), hole: solid("#000") }));
  const pts = useMemo(() => ring(8, 2.4, 0.4), []);
  useTick(time, (t) => {
    dishes.current.forEach((d, i) => d && (d.material = t > 0.6 + i * 0.3 ? m.dishOn : m.dish));
    beams.current.forEach((b, i) => { if (b) b.scale.y = Math.max(0.0001, ease(seg(t, 3 + i * 0.08, 4 + i * 0.08))); });
    setScale(img.current, ease(seg(t, 4.4, 5.6)));
    if (img.current) img.current.rotation.z = t * 0.2;
  });
  return (
    <group>
      {pts.map((p, i) => {
        const a = Math.atan2(p[2], p[0]);
        const len = Math.hypot(2.4, 1.8);
        return (
          <group key={i}>
            <mesh ref={(el) => (dishes.current[i] = el)} position={p} rotation={[0, -a + Math.PI / 2, 0.6]} material={m.dish}>
              <sphereGeometry args={[0.28, 12, 6, 0, Math.PI * 2, 0, 1]} />
            </mesh>
            <group position={[p[0] / 2, 1.3, p[2] / 2]} rotation={[0, -a, Math.atan2(2.4, 1.8)]}>
              <mesh ref={(el) => (beams.current[i] = el)} material={m.beam}><cylinderGeometry args={[0.012, 0.012, len, 3]} /></mesh>
            </group>
          </group>
        );
      })}
      <group ref={img} position={[0, 2.3, 0]}>
        <mesh material={m.ring}><torusGeometry args={[0.6, 0.18, 12, 48]} /></mesh>
        <mesh material={m.hole}><circleGeometry args={[0.45, 32]} /></mesh>
      </group>
    </group>
  );
}

// 2020 — mRNA vaccines: lipid capsules deliver instructions, the cell shows spikes, antibodies respond
function MRna({ time }) {
  const caps = useRef([]), spikes = useRef([]), abs = useRef([]);
  const m = useMats(() => ({ cell: solid("#be185d", { transparent: true, opacity: 0.35 }), cap: glow("#f9a8d4", 1.2), spike: glow("#f472b6", 1.6), ab: glow("#38bdf8", 2) }));
  const starts = useMemo(() => sphere(8, 3.2), []);
  const surf = useMemo(() => sphere(18, 1.1), []);
  const abPts = useMemo(() => sphere(10, 2.4), []);
  useTick(time, (t) => {
    caps.current.forEach((c, i) => {
      if (!c) return;
      const k = ease(seg(t, 0.5 + i * 0.15, 2.4 + i * 0.15));
      c.position.set(starts[i][0] * (1 - k), 2 + starts[i][1] * (1 - k) * 0.4, starts[i][2] * (1 - k));
      setScale(c, k < 1 ? 1 : 0);
    });
    spikes.current.forEach((s, i) => setScale(s, ease(seg(t, 3 + i * 0.08, 3.6 + i * 0.08))));
    abs.current.forEach((a, i) => {
      if (!a) return;
      const k = ease(seg(t, 5.4 + i * 0.1, 6.8 + i * 0.1));
      const target = surf[i];
      a.position.set(abPts[i][0] + (target[0] * 1.25 - abPts[i][0]) * k, 2 + abPts[i][1] + (target[1] * 1.25 - abPts[i][1]) * k, abPts[i][2] + (target[2] * 1.25 - abPts[i][2]) * k);
      setScale(a, seg(t, 5.2, 5.6));
    });
  });
  return (
    <group>
      <mesh position={[0, 2, 0]} material={m.cell}><sphereGeometry args={[1, 24, 16]} /></mesh>
      {starts.map((_, i) => <mesh key={i} ref={(el) => (caps.current[i] = el)} rotation={[0, 0, 0.6]} material={m.cap}><capsuleGeometry args={[0.08, 0.22, 4, 8]} /></mesh>)}
      {surf.map((p, i) => {
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...p).normalize());
        return <mesh key={i} ref={(el) => (spikes.current[i] = el)} position={[p[0], 2 + p[1], p[2]]} quaternion={q} material={m.spike}><coneGeometry args={[0.06, 0.25, 6]} /></mesh>;
      })}
      {abPts.map((_, i) => (
        <group key={i} ref={(el) => (abs.current[i] = el)}>
          <mesh material={m.ab}><cylinderGeometry args={[0.02, 0.02, 0.2, 4]} /></mesh>
          <mesh position={[0.06, 0.13, 0]} rotation={[0, 0, -0.6]} material={m.ab}><cylinderGeometry args={[0.02, 0.02, 0.14, 4]} /></mesh>
          <mesh position={[-0.06, 0.13, 0]} rotation={[0, 0, 0.6]} material={m.ab}><cylinderGeometry args={[0.02, 0.02, 0.14, 4]} /></mesh>
        </group>
      ))}
    </group>
  );
}

// 2020 — AlphaFold: a straight chain of amino acids folds into its 3D shape
function AlphaFold({ time }) {
  const beads = useRef([]), grp = useRef();
  const n = 40;
  const { line, fold, mats } = useMemo(() => {
    const knot = new THREE.TorusKnotGeometry(0.8, 0.2, n, 3, 2, 3).attributes.position;
    const fold = Array.from({ length: n }, (_, i) => [knot.getX(i * 4 % knot.count), knot.getY(i * 4 % knot.count), knot.getZ(i * 4 % knot.count)]);
    const curve = new THREE.TorusKnotGeometry(0.85, 0.01, n * 4, 3, 2, 3);
    const c = curve.attributes.position;
    for (let i = 0; i < n; i++) { const j = Math.floor((i / n) * (c.count / 3)) * 3; fold[i] = [c.getX(j), c.getY(j), c.getZ(j)]; }
    const line = Array.from({ length: n }, (_, i) => [-2.6 + (i / (n - 1)) * 5.2, 0, 0]);
    const mats = Array.from({ length: n }, (_, i) => glow(new THREE.Color().setHSL(i / n * 0.8, 0.8, 0.6), 1.4));
    return { line, fold, mats };
  }, []);
  useTick(time, (t) => {
    const k = ease(seg(t, 1, 5));
    beads.current.forEach((b, i) => {
      if (!b) return;
      const w = t < 1 ? Math.sin(t * 3 + i * 0.5) * 0.08 : 0;
      b.position.set(line[i][0] + (fold[i][0] - line[i][0]) * k, line[i][1] + w + (fold[i][1] - line[i][1]) * k, line[i][2] + (fold[i][2] - line[i][2]) * k);
    });
    grp.current.rotation.y = seg(t, 4, 9) * Math.PI * 1.5;
  });
  return (
    <group ref={grp} position={[0, 2.1, 0]}>
      {line.map((_, i) => <mesh key={i} ref={(el) => (beads.current[i] = el)} material={mats[i]}><sphereGeometry args={[0.09, 10, 8]} /></mesh>)}
    </group>
  );
}

// 2021 — James Webb: Ariane 5 launches, the golden mirror unfolds, the first galaxies appear
function Webb({ time }) {
  const rocket = useRef(), flame = useRef(), segs = useRef([]), gal = useRef();
  const m = useMats(() => ({ body: solid("#f8fafc"), cone: solid("#94a3b8"), flame: glow("#fb923c", 3), gold: glow("#fbbf24", 0.9, { metalness: 1, roughness: 0.2 }), gal: glow("#c4b5fd", 2) }));
  const hex = useMemo(() => {
    const out = [[0, 0]];
    for (let r = 1; r <= 2; r++) for (let i = 0; i < 6 * r; i++) {
      const a = (i / (6 * r)) * Math.PI * 2;
      out.push([Math.cos(a) * 0.36 * r, Math.sin(a) * 0.36 * r]);
    }
    return out.slice(0, 18);
  }, []);
  const galaxies = useMemo(() => Array.from({ length: 24 }, () => [(Math.random() - 0.5) * 5, 1.5 + Math.random() * 2.5, -1.5 - Math.random()]), []);
  useTick(time, (t) => {
    const up = seg(t, 0.4, 2.6);
    rocket.current.position.y = 0.2 + up * up * 8;
    rocket.current.visible = t < 2.6;
    setScale(flame.current, t > 0.3 && t < 2.6 ? 0.8 + Math.random() * 0.3 : 0);
    segs.current.forEach((s, i) => {
      if (!s) return;
      const k = ease(seg(t, 3 + (i % 6) * 0.15, 5 + (i % 6) * 0.15));
      s.position.set(hex[i][0] * k, 2.5 + hex[i][1] * k, 0);
      setScale(s, seg(t, 2.8, 3.2));
    });
    setScale(gal.current, seg(t, 6, 7.2));
  });
  return (
    <group>
      <group ref={rocket}>
        <mesh position={[0, 0.8, 0]} material={m.body}><cylinderGeometry args={[0.18, 0.18, 1.6, 12]} /></mesh>
        <mesh position={[0, 1.8, 0]} material={m.cone}><coneGeometry args={[0.18, 0.4, 12]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.26, 0.5, 0]} material={m.body}><cylinderGeometry args={[0.08, 0.08, 1, 8]} /></mesh>)}
        <mesh ref={flame} position={[0, -0.25, 0]} rotation={[Math.PI, 0, 0]} material={m.flame}><coneGeometry args={[0.2, 0.7, 10]} /></mesh>
      </group>
      {hex.map((_, i) => <mesh key={i} ref={(el) => (segs.current[i] = el)} rotation={[Math.PI / 2, Math.PI / 6, 0]} material={m.gold}><cylinderGeometry args={[0.19, 0.19, 0.03, 6]} /></mesh>)}
      <group ref={gal}>{galaxies.map((g, i) => <mesh key={i} position={g} rotation={[i, i * 2, 0]} scale={[1, 0.35, 1]} material={m.gal}><sphereGeometry args={[0.07, 8, 6]} /></mesh>)}</group>
    </group>
  );
}

// 2022 — Fusion ignition: laser beams converge on a pellet, a tiny sun ignites for an instant
function Fusion({ time }) {
  const beams = useRef([]), sun = useRef(), halo = useRef();
  const m = useMats(() => ({ beam: glow("#ef4444", 2), sun: glow("#fde047", 4), halo: glow("#f97316", 2, { transparent: true, opacity: 0.4 }), shell: solid("#475569", { metalness: 0.9 }) }));
  const dirs = useMemo(() => sphere(14, 2.4), []);
  useTick(time, (t) => {
    beams.current.forEach((b, i) => { if (b) { b.scale.y = Math.max(0.0001, ease(seg(t, 0.5 + i * 0.05, 2.6))); b.visible = t < 3.4; } });
    const ign = seg(t, 3, 3.5) * (1 - seg(t, 5, 5.6));
    setScale(sun.current, ign * 0.7 + 0.05);
    setScale(halo.current, ign * 1.4);
  });
  return (
    <group position={[0, 2.2, 0]}>
      {dirs.map((d, i) => {
        const v = new THREE.Vector3(...d);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
        return (
          <group key={i} position={d} quaternion={q}>
            <mesh ref={(el) => (beams.current[i] = el)} position={[0, -1.2, 0]} material={m.beam}><cylinderGeometry args={[0.02, 0.02, 2.4, 4]} /></mesh>
          </group>
        );
      })}
      <mesh ref={sun} material={m.sun}><icosahedronGeometry args={[1, 2]} /></mesh>
      <mesh ref={halo} material={m.halo}><icosahedronGeometry args={[1, 2]} /></mesh>
    </group>
  );
}

// 2028 — Abyss swarms: drones sweep the sea and collect the plastic
function Swarms({ time }) {
  const drones = useRef([]), bits = useRef([]);
  const m = useMats(() => ({ sea: solid("#0e7490", { transparent: true, opacity: 0.7, metalness: 0.2 }), bit: glow("#f43f5e", 0.8), drone: glow("#34d399", 1.8) }));
  const bitPts = useMemo(() => Array.from({ length: 22 }, (_, i) => { const a = i * 2.4, r = 0.4 + (i % 7) * 0.3; return [Math.cos(a) * r, 0.62, Math.sin(a) * r]; }), []);
  useTick(time, (t) => {
    const sweep = seg(t, 1, 7);
    drones.current.forEach((d, i) => {
      if (!d) return;
      const a = t * 1.3 + i * 0.5, r = 0.4 + sweep * 2 + Math.sin(i) * 0.3;
      d.position.set(Math.cos(a) * r, 0.9 + Math.sin(t * 3 + i) * 0.08, Math.sin(a) * r);
      setScale(d, seg(t, 0.5, 1));
    });
    bits.current.forEach((b, i) => {
      const r = Math.hypot(bitPts[i][0], bitPts[i][2]);
      setScale(b, 0.5 + sweep * 2 > r + 0.2 ? 0 : 1);
    });
  });
  return (
    <group>
      <mesh position={[0, 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]} material={m.sea}><circleGeometry args={[2.8, 40]} /></mesh>
      {bitPts.map((p, i) => <mesh key={i} ref={(el) => (bits.current[i] = el)} position={p} rotation={[i, i, 0]} material={m.bit}><boxGeometry args={[0.12, 0.04, 0.08]} /></mesh>)}
      {Array.from({ length: 16 }, (_, i) => <mesh key={i} ref={(el) => (drones.current[i] = el)} material={m.drone}><tetrahedronGeometry args={[0.1]} /></mesh>)}
    </group>
  );
}

// 2030 — Citizen grid: rooftops light up, energy flows between neighbours
function Grid({ time }) {
  const roofs = useRef([]), pulses = useRef([]);
  const m = useMats(() => ({ house: solid("#334155"), roofOff: solid("#1e293b"), roofOn: glow("#fde047", 1.4), pulse: glow("#fde047", 3) }));
  const houses = useMemo(() => { const a = []; for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) a.push([x * 1.3, z * 1.3]); return a; }, []);
  const links = useMemo(() => houses.flatMap((h, i) => houses.map((g, j) => (j > i && Math.hypot(h[0] - g[0], h[1] - g[1]) < 1.4 ? [h, g] : null)).filter(Boolean)), [houses]);
  useTick(time, (t) => {
    roofs.current.forEach((r, i) => r && (r.material = t > 1 + i * 0.35 ? m.roofOn : m.roofOff));
    pulses.current.forEach((p, i) => {
      if (!p) return;
      const [a, b] = links[i];
      const k = ((t * 0.7 + i * 0.13) % 1);
      p.position.set(a[0] + (b[0] - a[0]) * k, 0.9, a[1] + (b[1] - a[1]) * k);
      setScale(p, seg(t, 4, 4.5));
    });
  });
  return (
    <group>
      {houses.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.4, 0]} material={m.house}><boxGeometry args={[0.7, 0.8, 0.7]} /></mesh>
          <mesh ref={(el) => (roofs.current[i] = el)} position={[0, 0.95, 0]} rotation={[0, Math.PI / 4, 0]} material={m.roofOff}><coneGeometry args={[0.55, 0.35, 4]} /></mesh>
        </group>
      ))}
      {links.map((_, i) => <mesh key={i} ref={(el) => (pulses.current[i] = el)} material={m.pulse}><sphereGeometry args={[0.06, 8, 6]} /></mesh>)}
    </group>
  );
}

// 2031 — Open medicine: one formula is copied and sent to every village
function OpenMed({ time }) {
  const copies = useRef([]), pads = useRef([]);
  const m = useMats(() => ({ crystal: glow("#34d399", 1.6), pad: solid("#334155"), padOn: glow("#34d399", 1) }));
  const spots = useMemo(() => ring(8, 2.4, 0.3), []);
  useTick(time, (t) => {
    copies.current.forEach((c, i) => {
      if (!c) return;
      const k = ease(seg(t, 2 + i * 0.15, 4.5 + i * 0.15));
      c.position.set(spots[i][0] * k, 2 - k * 1.3 + Math.sin(k * Math.PI) * 0.8, spots[i][2] * k);
      c.rotation.y = t * 2;
      setScale(c, seg(t, 1.6, 2));
    });
    pads.current.forEach((p, i) => p && (p.material = t > 4.6 + i * 0.15 ? m.padOn : m.pad));
  });
  return (
    <group>
      <mesh position={[0, 2, 0]} scale={[1, 1.6, 1]} material={m.crystal}><octahedronGeometry args={[0.3]} /></mesh>
      {spots.map((p, i) => (
        <group key={i}>
          <mesh ref={(el) => (pads.current[i] = el)} position={[p[0], 0.1, p[2]]} material={m.pad}><cylinderGeometry args={[0.3, 0.35, 0.2, 8]} /></mesh>
          <mesh ref={(el) => (copies.current[i] = el)} scale={[1, 1.6, 1]} material={m.crystal}><octahedronGeometry args={[0.14]} /></mesh>
        </group>
      ))}
    </group>
  );
}

// 2033 — ORACLE: the eye opens, wires reach every network node, then the nodes turn red
function Oracle({ time, tint }) {
  const lid = useRef(), wires = useRef([]), nodes = useRef([]);
  const m = useMats(() => ({ eye: solid("#f8fafc"), iris: glow(tint || "#ef4444", 2.5), wire: glow("#38bdf8", 1.2), node: glow("#38bdf8", 1.6), red: glow(tint || "#ef4444", 2.4), lid: solid("#0f172a") }));
  const pts = useMemo(() => sphere(14, 2.5).map((p) => [p[0], Math.abs(p[1]) * 0.8 + 0.4, p[2]]), []);
  useTick(time, (t) => {
    if (lid.current) lid.current.scale.y = Math.max(0.0001, 1 - ease(seg(t, 0.4, 1.6)));
    wires.current.forEach((w, i) => { if (w) { w.scale.y = Math.max(0.0001, ease(seg(t, 1.8 + i * 0.12, 3 + i * 0.12))); w.material = t > 5 + i * 0.1 ? m.red : m.wire; } });
    nodes.current.forEach((n, i) => { if (n) { n.material = t > 5 + i * 0.1 ? m.red : m.node; setScale(n, seg(t, 2.6 + i * 0.12, 3 + i * 0.12)); } });
  });
  return (
    <group>
      <group position={[0, 2.2, 0]}>
        <mesh material={m.eye}><sphereGeometry args={[0.45, 20, 14]} /></mesh>
        <mesh position={[0, 0, 0.4]} material={m.iris}><circleGeometry args={[0.2, 24]} /></mesh>
        <mesh ref={lid} position={[0, 0, 0.01]} material={m.lid}><sphereGeometry args={[0.47, 20, 14]} /></mesh>
      </group>
      {pts.map((p, i) => {
        const from = new THREE.Vector3(0, 2.2, 0), to = new THREE.Vector3(...p);
        const len = from.distanceTo(to);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
        return (
          <group key={i}>
            <group position={from.toArray()} quaternion={q}>
              <mesh ref={(el) => (wires.current[i] = el)} position={[0, len / 2, 0]} material={m.wire}><cylinderGeometry args={[0.012, 0.012, len, 3]} /></mesh>
            </group>
            <mesh ref={(el) => (nodes.current[i] = el)} position={p} material={m.node}><boxGeometry args={[0.14, 0.14, 0.14]} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

// 2033 — The great blackout: a city's lights go out in a wave
function Blackout({ time }) {
  const wins = useRef([]);
  const m = useMats(() => ({ tower: solid("#1e293b"), on: glow("#fde68a", 1.4), off: solid("#0b1120") }));
  const towers = useMemo(() => { const a = []; for (let x = -2; x <= 2; x++) for (let z = -1; z <= 1; z++) a.push([x * 0.8, z * 0.8, 0.8 + ((x * 7 + z * 13 + 20) % 5) * 0.45]); return a; }, []);
  useTick(time, (t) => {
    wins.current.forEach((w, i) => { if (w) w.material = t > 1.5 + (towers[i][0] + 2) * 0.9 + Math.sin(i) * 0.2 ? m.off : m.on; });
  });
  return towers.map(([x, z, h], i) => (
    <group key={i} position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]} material={m.tower}><boxGeometry args={[0.55, h, 0.55]} /></mesh>
      <mesh ref={(el) => (wins.current[i] = el)} position={[0, h / 2, 0.281]} material={m.on}><planeGeometry args={[0.4, h * 0.85]} /></mesh>
    </group>
  ));
}

// 2034 — Offline libraries: books pile up, a radio mast broadcasts the saved knowledge
function Offline({ time }) {
  const books = useRef([]), waves = useRef([]);
  const m = useMats(() => ({ wave: glow("#f87171", 1.4, { transparent: true }), mast: solid("#94a3b8", { metalness: 0.9 }) }));
  const colors = useMemo(() => Array.from({ length: 14 }, (_, i) => solid(["#b91c1c", "#1d4ed8", "#a16207", "#15803d"][i % 4])), []);
  useTick(time, (t) => {
    books.current.forEach((b, i) => {
      if (!b) return;
      const k = ease(seg(t, 0.4 + i * 0.22, 0.9 + i * 0.22));
      b.position.y = 0.06 + i * 0.13 + (1 - k) * 2;
      setScale(b, k > 0 ? 1 : 0);
    });
    waves.current.forEach((w, i) => {
      if (!w) return;
      const p = ((t * 0.6 + i / 4) % 1);
      const sc = t > 4 ? 0.2 + p * 2.6 : 0.0001;
      w.scale.set(sc, sc, 1);
      w.material.opacity = 1 - p;
    });
  });
  return (
    <group>
      {colors.map((mat, i) => <mesh key={i} ref={(el) => (books.current[i] = el)} position={[-1.2, 0, 0]} rotation={[0, i * 0.4, 0]} material={mat}><boxGeometry args={[0.7, 0.12, 0.5]} /></mesh>)}
      <mesh position={[1, 1.5, 0]} material={m.mast}><cylinderGeometry args={[0.04, 0.1, 3, 6]} /></mesh>
      {Array.from({ length: 4 }, (_, i) => <mesh key={i} ref={(el) => (waves.current[i] = el)} position={[1, 3, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.wave.clone()}><torusGeometry args={[1, 0.015, 4, 48]} /></mesh>)}
    </group>
  );
}

// 2036 — Seeds of renewal: the ice melts, a seed sprouts, a field grows around it
function Seeds({ time }) {
  const ice = useRef(), stem = useRef(), leaves = useRef(), field = useRef([]);
  const m = useMats(() => ({ ice: solid("#bae6fd", { transparent: true, opacity: 0.5, roughness: 0.1 }), soil: solid("#3f2d20", { roughness: 1 }), seed: solid("#a16207"), green: glow("#4ade80", 0.6) }));
  const spots = useMemo(() => [...ring(6, 1.2, 0.5, 0.3), ...ring(10, 2.2, 0.5)], []);
  useTick(time, (t) => {
    setScale(ice.current, 1 - ease(seg(t, 0.8, 2.6)));
    stem.current.scale.y = Math.max(0.0001, ease(seg(t, 3, 5.2)));
    setScale(leaves.current, ease(seg(t, 4.8, 6)));
    field.current.forEach((f, i) => { if (f) f.scale.y = Math.max(0.0001, ease(seg(t, 5.8 + (i % 10) * 0.12, 7.2 + (i % 10) * 0.12))); });
  });
  return (
    <group>
      <mesh position={[0, 0.25, 0]} material={m.soil}><cylinderGeometry args={[2.7, 2.8, 0.5, 24]} /></mesh>
      <mesh position={[0, 0.55, 0]} material={m.seed}><sphereGeometry args={[0.08, 8, 6]} /></mesh>
      <mesh ref={ice} position={[0, 0.9, 0]} material={m.ice}><boxGeometry args={[0.7, 0.7, 0.7]} /></mesh>
      <group position={[0, 0.5, 0]}>
        <mesh ref={stem} position={[0, 0, 0]} material={m.green}><cylinderGeometry args={[0.04, 0.05, 1.8, 6]} /></mesh>
        <group ref={leaves} position={[0, 1.6, 0]}>
          {[0, 2.1, 4.2].map((a) => <mesh key={a} rotation={[0.6, a, 0]} position={[Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2]} scale={[1, 0.15, 0.5]} material={m.green}><sphereGeometry args={[0.3, 8, 6]} /></mesh>)}
        </group>
      </group>
      {spots.map((p, i) => <mesh key={i} ref={(el) => (field.current[i] = el)} position={[p[0], 0.5, p[2]]} material={m.green}><coneGeometry args={[0.08, 0.6, 5]} /></mesh>)}
    </group>
  );
}

// 2040 — The human-machine pact: a human hand and a machine hand meet, a ring of light seals it
function Pact({ time, tint }) {
  const human = useRef(), machine = useRef(), seal = useRef();
  const m = useMats(() => ({ human: solid("#fcd34d", { roughness: 0.6 }), machine: solid("#94a3b8", { metalness: 0.9, roughness: 0.2 }), seal: glow(tint || "#34d399", 2.5) }));
  const hand = (mat) => (
    <group>
      <mesh rotation={[0, 0, Math.PI / 2]} material={mat}><capsuleGeometry args={[0.12, 0.7, 4, 8]} /></mesh>
      <mesh position={[0.55, 0, 0]} material={mat}><boxGeometry args={[0.32, 0.12, 0.28]} /></mesh>
      {[-0.09, -0.03, 0.03, 0.09].map((z) => <mesh key={z} position={[0.8, 0, z]} rotation={[0, 0, Math.PI / 2]} material={mat}><capsuleGeometry args={[0.025, 0.16, 3, 6]} /></mesh>)}
    </group>
  );
  useTick(time, (t) => {
    const k = ease(seg(t, 0.5, 3.2));
    human.current.position.x = -2.6 + k * 1.5;
    machine.current.position.x = 2.6 - k * 1.5;
    setScale(seal.current, ease(seg(t, 3.4, 4.6)) * (1 + Math.sin(t * 3) * 0.04));
  });
  return (
    <group position={[0, 2, 0]}>
      <group ref={human}>{hand(m.human)}</group>
      <group ref={machine} rotation={[0, Math.PI, 0]}>{hand(m.machine)}</group>
      <mesh ref={seal} material={m.seal}><torusGeometry args={[0.7, 0.04, 8, 64]} /></mesh>
    </group>
  );
}

// exhibit id → scene. Unknown ids fall back to the artifact's shape.
const BY_ID = {
  smartphone: Smartphone, higgs: Higgs, crispr: Crispr, philae: Philae, paris: Paris,
  gw: Waves, blackhole: BlackHole, mrna: MRna, alphafold: AlphaFold, jwst: Webb, fusion: Fusion,
  swarms: Swarms, grid: Grid, openmed: OpenMed, oracle: Oracle,
  blackout: Blackout, offline: Offline, seeds: Seeds, pact: Pact,
  "pact-alliance": Pact, "pact-fragile": Offline, "pact-domination": Oracle
};
export const sceneFor = (id) => BY_ID[id] || null;
