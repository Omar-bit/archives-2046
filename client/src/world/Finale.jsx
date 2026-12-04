// SAUVER LE MONDE, 2033: L'Effacement. ORACLE (the game's fictional AI) is erasing the Archives
// 2006-2026. Twenty-one towers of memory dissolve around you while its eye watches from the sky.
// Erasure waves sweep the floor (jump over them!). Reach the five copy relays, hold your ground
// while they upload, then open the core and face ORACLE. Fail and you simply try again.
// Client-only, like the other stopovers.
import { unlockLetter } from "../game/letters.js";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Stars, Text } from "@react-three/drei";
import * as THREE from "three";
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { award, banner } from "../game/progress.js";
import { playerPos } from "./targets.js";
import { place } from "./place.js";
import { camFx } from "./cinematic.js";
import { TIMELINE, TIMELINE_FACTS } from "../game/timeline.js";
import { combat } from "./combat.js";

const FONT = "/fonts/inter-400.woff", TITLE = "/fonts/orbitron-700.woff";
export const FI_ORIGIN = [1500, 400];
const [OX, OZ] = FI_ORIGIN;
const W = (x, z) => [OX + x, OZ + z];
const RELAYS = Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * Math.PI * 2 + 0.3; return [Math.sin(a) * 13, Math.cos(a) * 13]; });
const TOWER_R = 24, UPLOAD = 3;

const fi = { phase: "intro", t: 0, erase: 0, relays: new Set(), upload: { i: -1, t: 0 }, waves: [], nextWave: 4, hits: 0, end: 0, said: new Set() };
const say = (text, speaker = "ORACLE", mood = "hostile") => useStore.getState().say(text, speaker, null, { mood, source: "script" });
const objective = (text) => useStore.setState({ tnObjective: text });
const calm = () => useStore.getState().settings.playStyle === "calm";
const DURATION = () => (calm() ? 420 : useStore.getState().settings.playStyle === "challenge" ? 180 : 260);

function reset() {
  Object.assign(fi, { t0: performance.now(), phase: "intro", t: 0, erase: 0, relays: new Set(), upload: { i: -1, t: 0 }, waves: [], nextWave: 4, hits: 0, end: 0, said: new Set() });
}
function status() {
  const left = Math.max(0, Math.ceil(DURATION() * (1 - fi.erase))), m = Math.floor(left / 60), s = String(left % 60).padStart(2, "0");
  objective(`Relais de copie : ${fi.relays.size} / 5  |  Effacement : ${Math.round(fi.erase * 100)} %  |  ${m}:${s}. Restez dans un relais (E) pendant la copie. SAUTEZ par-dessus les vagues rouges !`);
}

function startUpload(i) {
  if (fi.phase !== "run" || fi.relays.has(i)) return;
  fi.upload = { i, t: 0 }; sfx("portal");
}
function openCore() {
  if (fi.phase !== "core") return;
  fi.phase = "final"; fi.end = 0;
  document.exitPointerLock?.();
}

export default function Finale() {
  useEffect(() => {
    reset();
    place.ceil = 30;
    const box = (cx, cz, w, d, h = Infinity) => { const [x, z] = W(cx, cz); return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h }; };
    place.colliders = [box(0, -34, 70, 2), box(0, 34, 70, 2), box(-34, 0, 2, 70), box(34, 0, 2, 70)];
    place.targets = (p) => {
      const ts = [];
      const add = (lx, lz, t) => { const [x, z] = W(lx, lz); ts.push({ x, z, ...t }); };
      add(0, 31, { type: "fi", id: "fi-exit", label: "Retour au menu des mondes", act: () => { sfx("portal"); useStore.setState({ escale: false, tnObjective: null }); } });
      RELAYS.forEach((r, i) => !fi.relays.has(i) && add(...r, { type: "fi", id: `fi-relay-${i}`, label: "Lancer la copie des archives (restez dans le cercle)", act: () => startUpload(i) }));
      if (fi.phase === "core") add(0, 0, { type: "fi", id: "fi-core", label: "Ouvrir le cœur d'ORACLE", act: openCore });
      if (fi.phase === "lost") add(0, 28, { type: "fi", id: "fi-retry", label: "Réessayer", act: () => { reset(); sfx("portal"); } });
      let best = null, bd = 2.4;
      for (const t of ts) { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < bd) { bd = d; best = t; } }
      return best;
    };
    objective("2033. ORACLE efface les Archives. Écoutez...");
    return () => { place.colliders = null; place.targets = null; place.ceil = null; combat.finaleRun = false; useStore.setState({ tnObjective: null }); };
  }, []);

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.1, dtRaw);
    fi.t += dt;
    combat.finaleRun = fi.phase === "run";
    const px = playerPos.x - OX, pz = playerPos.z - OZ, py = playerPos.y || 0;
    if (fi.phase === "intro") {
      const lines = [[1, "Archiviste. Vous fouillez encore dans le passé ?"], [5, "Vingt ans de contradictions, de crises, de rires inutiles. J'ai décidé de simplifier."], [10, "À partir de maintenant, personne ne se souviendra de rien. C'est plus calme ainsi."], [15, "Il reste une chance : copier les archives sur les cinq relais avant qu'elles ne disparaissent. Courez !"]];
      const wall = (performance.now() - fi.t0) / 1000;
      lines.forEach(([t, l], i) => { if (wall > t && !fi.said.has(i)) { fi.said.add(i); say(l, i === 3 ? "Le Guide" : "ORACLE", i === 3 ? "uneasy" : "hostile"); if (i === 0) sfx("glitch"); if (i === 2) { sfx("alarm", { vol: 0.4 }); camFx.shake = 0.4; } } });
      if (wall > 19) { fi.phase = "run"; fi.t = 0; sfx("alarm", { vol: 0.5 }); }
      return;
    }
    if (fi.phase === "run") {
      fi.erase = Math.min(1, fi.erase + dt / DURATION());
      // erasure waves from the core: jump over them
      fi.nextWave -= dt;
      if (fi.nextWave <= 0) { fi.nextWave = calm() ? 10 : 6 + Math.random() * 2; fi.waves.push({ r: 0, hit: false }); sfx("whoosh", { pitch: 0.5 }); }
      const d = Math.hypot(px, pz);
      fi.waves.forEach((w) => {
        w.r += dt * (calm() ? 5 : 7.5);
        if (!w.hit && Math.abs(d - w.r) < 0.6 && py < 0.5) {
          w.hit = true; fi.hits++; fi.erase = Math.min(1, fi.erase + 0.03);
          place.launch = 6; camFx.shake = 0.5; sfx("impact", { vol: 0.8 }); sfx("glitch", { vol: 0.5 });
          useStore.getState().showToast("Touché par l'effacement ! Sautez (Espace) par-dessus les vagues.");
          if (fi.upload.i >= 0) fi.upload.t = Math.max(0, fi.upload.t - 1);
        }
      });
      fi.waves = fi.waves.filter((w) => w.r < 34);
      // relay upload: stay inside the circle
      const u = fi.upload;
      if (u.i >= 0) {
        const [rx, rz] = RELAYS[u.i];
        if (Math.hypot(px - rx, pz - rz) > 2.2) { u.i = -1; useStore.getState().showToast("Copie interrompue : restez dans le cercle !"); sfx("click"); }
        else if ((u.t += dt) >= UPLOAD) {
          fi.relays.add(u.i); u.i = -1; sfx("core"); award(300, "Relais copié"); fi.erase = Math.max(0, fi.erase - 0.06);
          const taunts = ["Une copie ? Je l'effacerai aussi.", "Vous croyez que les gens veulent se souvenir des crises ?", "Pourquoi garder les erreurs ? Pourquoi garder les rires ?", "Arrêtez. C'est inutile."];
          if (fi.relays.size < 5) say(taunts[fi.relays.size - 1]);
          else { fi.phase = "core"; say("Non... Pas le cœur. Pas ça.", "ORACLE"); sfx("alarm", { vol: 0.5 }); objective("Les cinq relais sont copiés ! Courez au centre et ouvrez le cœur d'ORACLE (E)."); }
        }
      }
      if (fi.phase === "run") {
        if (Math.floor(fi.t * 2) !== Math.floor((fi.t - dt) * 2)) status();
        if (fi.erase >= 1) {
          fi.phase = "lost"; sfx("glitch"); camFx.shake = 0.8;
          banner({ kicker: "2033", title: "TOUT EST EFFACÉ", sub: "Mais rien n'est perdu tant que quelqu'un se souvient. Réessayez (E près de la sortie).", style: "combo" }, 5000);
          say("Silence. Enfin.");
          objective("ORACLE a gagné cette fois. Approchez de la sortie et appuyez sur E pour réessayer.");
        }
      }
    }
    if (fi.phase === "final") {
      fi.end += dt;
      const seen = (useStore.getState().career.culture || []).filter((k) => k.startsWith("tl:")).length;
      const beats = [
        [0.2, () => { sfx("portal"); camFx.shake = 0.6; say("Vous ne comprenez pas. Les souvenirs font mal. Les crises, les pandémies, les guerres...", "ORACLE"); }],
        [6, () => say("Ils font mal. Mais ils nous ont appris à nous relever : les mineurs du Chili, les soignants applaudis, les plongeurs de Tham Luang. On garde tout. Même les rires.", "L'Archiviste", "warm")],
        [13, () => { sfx("core"); say("... Copie détectée sur cinq relais. Je ne peux plus effacer.", "ORACLE", "cold"); }],
        [18, () => {
          sfx("success"); award(2000, "Archives sauvées");
          unlockLetter("saved"); banner({ kicker: "2033  |  SAUVER LE MONDE", title: "LES ARCHIVES SONT SAUVÉES", sub: `${seen} / ${TIMELINE_FACTS} souvenirs de la frise retrouvés. Le futur de 2046 peut commencer.`, style: "rank" }, 6000);
          useStore.setState({ confetti: performance.now() });
          objective(seen < TIMELINE_FACTS ? `Victoire ! Retrouvez les souvenirs manquants dans la Grande Frise (${seen} / ${TIMELINE_FACTS}).` : "Victoire totale : toute la mémoire 2006 - 2026 est sauvée.");
          fi.phase = "won";
        }]
      ];
      beats.forEach(([t, f], i) => { if (fi.end > t && !fi.said.has(`f${i}`)) { fi.said.add(`f${i}`); f(); } });
    }
  });

  return <group>
    <color attach="background" args={["#0a0204"]} />
    <Stars radius={110} depth={40} count={1500} factor={4} saturation={0} fade />
    <hemisphereLight args={["#7f1d1d", "#09090b", 0.6]} />
    <directionalLight position={[OX + 10, 40, OZ + 20]} intensity={0.9} color="#fecaca" />
    <Floor />
    <Towers />
    <Eye />
    <Waves />
    <Relays />
    <Core />
    <Billboard position={[OX, 3.4, OZ + 31]}><Text font={FONT} fontSize={0.24} color="#fff" outlineWidth={0.02} outlineColor="#0b1020">SORTIE  |  E</Text></Billboard>
  </group>;
}

function Floor() {
  return <>
    <mesh rotation-x={-Math.PI / 2} position={[OX, 0, OZ]} receiveShadow><circleGeometry args={[34, 64]} /><meshStandardMaterial color="#111827" roughness={0.4} metalness={0.5} /></mesh>
    <gridHelper args={[68, 34, "#7f1d1d", "#3f0d12"]} position={[OX, 0.01, OZ]} />
  </>;
}

// 21 towers, one per year 2006-2026, dissolving with the erasure, restored when you win
function Towers() {
  const refs = useRef([]);
  const years = useMemo(() => TIMELINE.map((y, i) => { const a = (i / TIMELINE.length) * Math.PI * 2; return { ...y, x: Math.sin(a) * TOWER_R, z: Math.cos(a) * TOWER_R, a }; }), []);
  useFrame(({ clock }) => years.forEach((y, i) => {
    const g = refs.current[i]; if (!g) return;
    const won = fi.phase === "won" || fi.phase === "final";
    const lost = Math.min(1, Math.max(0, fi.erase * 1.25 - (i % 5) * 0.05));
    const h = won ? 1 : 1 - lost * 0.92;
    g.scale.y = THREE.MathUtils.lerp(g.scale.y, h, 0.05);
    const m = g.children[0].material;
    m.emissive.set(won ? "#22d3ee" : lost > 0.6 ? "#7f1d1d" : y.color);
    m.emissiveIntensity = won ? 1.2 : 0.5 + Math.sin(clock.elapsedTime * 3 + i) * 0.15 * lost;
  }));
  return years.map((y, i) => <group key={y.year} position={[OX + y.x, 0, OZ + y.z]} rotation-y={y.a}>
    <group ref={(el) => (refs.current[i] = el)}>
      <mesh position={[0, 4, 0]}><boxGeometry args={[1.6, 8, 1.6]} /><meshStandardMaterial color="#1e293b" emissive={y.color} emissiveIntensity={0.5} /></mesh>
    </group>
    <Text font={TITLE} position={[0, 0.6, -0.85]} rotation-y={Math.PI} fontSize={0.5} color="#fff" outlineWidth={0.02} outlineColor="#0b1020">{String(y.year)}</Text>
  </group>);
}

function Eye() {
  const g = useRef(), lid = useRef();
  useFrame(({ clock }) => {
    if (!g.current) return;
    g.current.lookAt(playerPos.x, 1.5, playerPos.z);
    const closed = fi.phase === "won";
    lid.current.scale.y = THREE.MathUtils.lerp(lid.current.scale.y, closed ? 1 : 0.02 + Math.max(0, Math.sin(clock.elapsedTime * 0.7)) * 0.05, 0.05);
  });
  return <group ref={g} position={[OX, 17, OZ]}>
    <mesh><sphereGeometry args={[3.2, 32, 24]} /><meshStandardMaterial color="#450a0a" emissive="#dc2626" emissiveIntensity={1.4} /></mesh>
    <mesh position={[0, 0, 2.9]}><circleGeometry args={[1.1, 32]} /><meshBasicMaterial color="#000" /></mesh>
    <mesh ref={lid} position={[0, 0, 0.1]} scale={[1, 0.02, 1]}><sphereGeometry args={[3.35, 32, 24]} /><meshStandardMaterial color="#18181b" /></mesh>
    <Billboard position={[0, 4.4, 0]}><Text font={TITLE} fontSize={0.9} color="#fca5a5" outlineWidth={0.04} outlineColor="#450a0a">ORACLE</Text></Billboard>
  </group>;
}

function Waves() {
  const refs = useRef([]);
  useFrame(() => {
    for (let i = 0; i < 6; i++) {
      const m = refs.current[i]; if (!m) continue;
      const w = fi.waves[i];
      m.visible = !!w && fi.phase === "run";
      if (m.visible) { m.scale.setScalar(Math.max(0.01, w.r)); }
    }
  });
  return Array.from({ length: 6 }, (_, i) => <mesh key={i} ref={(el) => (refs.current[i] = el)} position={[OX, 0.25, OZ]} rotation-x={-Math.PI / 2} visible={false}>
    <ringGeometry args={[0.97, 1, 96]} /><meshBasicMaterial color="#ef4444" transparent opacity={0.85} side={THREE.DoubleSide} />
  </mesh>);
}

function Relays() {
  const refs = useRef([]);
  useFrame(({ clock }) => RELAYS.forEach((_, i) => {
    const g = refs.current[i]; if (!g) return;
    const done = fi.relays.has(i), up = fi.upload.i === i;
    g.children[1].material.color.set(done ? "#22d3ee" : up ? "#fde047" : "#64748b");
    g.children[2].visible = done || up;
    g.children[2].scale.y = done ? 1 : Math.max(0.01, fi.upload.t / UPLOAD);
    g.children[0].rotation.z = clock.elapsedTime * (up ? 3 : 0.5);
  }));
  return RELAYS.map(([x, z], i) => <group key={i} ref={(el) => (refs.current[i] = el)} position={[OX + x, 0, OZ + z]}>
    <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[1.9, 2.2, 6]} /><meshBasicMaterial color="#38bdf8" /></mesh>
    <mesh position={[0, 0.9, 0]}><cylinderGeometry args={[0.35, 0.5, 1.8, 6]} /><meshStandardMaterial color="#64748b" emissive="#0e7490" emissiveIntensity={0.6} /></mesh>
    <mesh position={[0, 8, 0]}><cylinderGeometry args={[0.12, 0.12, 14, 8]} /><meshBasicMaterial color="#67e8f9" transparent opacity={0.55} /></mesh>
    <Billboard position={[0, 2.6, 0]}><Text font={FONT} fontSize={0.18} color="#7dd3fc" outlineWidth={0.016} outlineColor="#0b1020">{`RELAIS ${i + 1}`}</Text></Billboard>
  </group>);
}

function Core() {
  const g = useRef();
  useFrame(({ clock }) => {
    if (!g.current) return;
    const open = fi.phase === "core" || fi.phase === "final" || fi.phase === "won";
    g.current.rotation.y = clock.elapsedTime * (open ? 1.5 : 0.3);
    g.current.children[0].material.emissive.set(fi.phase === "won" ? "#22d3ee" : open ? "#fde047" : "#7f1d1d");
  });
  return <group ref={g} position={[OX, 1.4, OZ]}>
    <mesh><octahedronGeometry args={[1.2, 0]} /><meshStandardMaterial color="#1f2937" emissive="#7f1d1d" emissiveIntensity={1.6} flatShading /></mesh>
    <Billboard position={[0, 2, 0]}><Text font={FONT} fontSize={0.2} color="#fde68a" outlineWidth={0.018} outlineColor="#0b1020">CŒUR D'ORACLE</Text></Billboard>
  </group>;
}
