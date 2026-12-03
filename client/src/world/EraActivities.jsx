// One hands-on activity per era, based on a real event of the time (or a real practice, for the
// imagined futures). Client-only: points and banners, never the shared game state.
//  2012  Red Bull Stratos (14 Oct 2012): jump from the capsule, glide down, land in the target.
//  2015  New Horizons at Pluto: Pluto gravity (about 6 % of Earth's), collect the hearts up high.
//  2030  Pedal power: a bike generator, pedal (E repeatedly) to light up the street.
//  2034  The blackout: find 3 batteries in the dark street and bring them to the radio.
import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Text } from "@react-three/drei";
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { award, banner } from "../game/progress.js";
import { expeditionOrigin } from "@shared/expeditions.js";
import { playerPos } from "./targets.js";
import { place } from "./place.js";
import TaskStations, { taskTarget } from "./TaskStations.jsx";

const FONT = "/fonts/inter-400.woff";
const HUB = [-20, 24];
const toast = (t) => useStore.getState().showToast(t);

const ACT = [
  { title: "Le saut de Stratos", kicker: "14 OCTOBRE 2012", label: "Monter dans la capsule Stratos",
    intro: "Le 14 octobre 2012, Felix Baumgartner saute d'une capsule à environ 39 km d'altitude et dépasse la vitesse du son en chute libre. À vous : sautez, planez, et posez-vous dans la cible !" },
  { title: "La gravité de Pluton", kicker: "14 JUILLET 2015", label: "Activer la gravité de Pluton",
    intro: "Le 14 juillet 2015, New Horizons survole Pluton. Là-bas, la gravité ne vaut qu'environ 6 % de celle de la Terre. Sautez très haut et attrapez les cinq cœurs avant la fin du chrono !" },
  { title: "Le vélo-générateur", kicker: "FUTUR IMAGINÉ  |  2030", label: "Pédaler pour éclairer la rue",
    intro: "Des vélos-générateurs existent déjà dans des écoles et des festivals. Pédalez (appuyez sur E plusieurs fois, vite !) pour rallumer les lampadaires du quartier." },
  { title: "La radio du refuge", kicker: "FUTUR IMAGINÉ  |  2034", label: "La radio du refuge",
    intro: "Le blackout a vidé les batteries. Trouvez les trois batteries qui brillent dans la rue et rapportez-les à la radio pour appeler les autres refuges." }
];
const HEARTS = [[-10, 14, 4], [4, 20, 6], [14, 8, 5], [-4, 2, 6.5], [8, -10, 5.5]];
const BATTERIES = [[18, 18], [-16, -12], [6, -30]];

export default function EraActivities({ era }) {
  const [ox, oz] = expeditionOrigin(era);
  const W = (x, z) => [ox + x, oz + z];
  const st = useRef({ phase: "idle", t: 0, got: new Set(), power: 0, carry: 0 });
  const [, tick] = useState(0);
  const refresh = () => tick((n) => n + 1);

  useEffect(() => {
    st.current = { phase: "idle", t: 0, got: new Set(), power: 0, carry: 0 };
    place.targets = (p) => {
      const task = taskTarget(p, era); if (task) return task;
      const [hx, hz] = W(...HUB);
      if (Math.hypot(p.x - hx, p.z - hz) > 2.6) return null;
      return { type: "act", id: `act-${era}`, label: ACT[era].label, act: () => start(era) };
    };
    const hint = setTimeout(() => toast(`Activité bonus : cherchez l'anneau jaune « ${ACT[era].title} » et appuyez sur E.`), 16000);
    return () => { clearTimeout(hint); place.targets = null; place.gravity = null; place.drag = null; place.ceil = null; place.launch = 0; };
  }, [era]);

  function start(e) {
    const s = st.current;
    if (e === 0) {
      if (s.phase === "fall") return;
      useStore.getState().say(ACT[0].intro, "Stratos", null, { source: "script" });
      place.ceil = 90; place.drag = 0.12; place.launch = 32; s.phase = "fall"; s.t = 0; sfx("whoosh"); sfx("jump");
    } else if (e === 1) {
      if (s.phase === "on") return;
      useStore.getState().say(ACT[1].intro, "New Horizons", null, { source: "script" });
      place.gravity = 0.18; place.ceil = 40; s.phase = "on"; s.t = 30; s.got = new Set(); sfx("portal");
    } else if (e === 2) {
      if (s.phase === "done") return toast("Le quartier est déjà éclairé. Merci !");
      if (s.phase === "idle") { useStore.getState().say(ACT[2].intro, "Inès", null, { source: "script" }); s.phase = "on"; }
      s.power = Math.min(1, s.power + 0.09); sfx("tick", { pitch: 0.8 + s.power });
    } else {
      if (s.phase === "done") return toast("Le refuge Nord répond chaque soir sur le canal 7.");
      if (s.phase === "idle") { useStore.getState().say(ACT[3].intro, "Gabriel", null, { source: "script" }); s.phase = "on"; return refresh(); }
      if (s.carry > 0) {
        s.phase = "done"; sfx("success"); award(700, "Radio rétablie");
        banner({ kicker: ACT[3].kicker, title: "LES REFUGES VOUS ENTENDENT", sub: "« Ici refuge Nord. Nous sommes douze. Nous avons des semences. Répondez. »", style: "rank" }, 4500);
      } else toast(`Batteries trouvées : ${s.got.size} / 3`);
    }
    refresh();
  }

  useFrame((_, dt) => {
    const s = st.current, px = playerPos.x - ox, pz = playerPos.z - oz, py = playerPos.y || 0;
    if (era === 0 && s.phase === "fall") {
      s.t += dt;
      if (s.t > 1 && py <= 0.02) {
        place.drag = null; place.ceil = null; s.phase = "idle";
        const d = Math.hypot(px - 4, pz - 6), ok = d < 3;
        sfx(ok ? "core" : "land"); award(ok ? 600 : 120, ok ? "Atterrissage parfait" : "Atterrissage");
        banner({ kicker: ACT[0].kicker, title: ok ? "DANS LA CIBLE !" : `À ${d.toFixed(1)} m DE LA CIBLE`, sub: "Baumgartner avait atteint environ 1 357 km/h en chute libre.", style: "rank" }, 3500);
        refresh();
      }
    }
    if (era === 1 && s.phase === "on") {
      s.t -= dt;
      HEARTS.forEach(([x, z, y], i) => { if (!s.got.has(i) && Math.hypot(px - x, pz - z) < 1.6 && Math.abs(py + 1 - y) < 1.8) { s.got.add(i); sfx("pickup", { pitch: 1 + i * 0.1 }); award(80, "Cœur de Pluton"); refresh(); } });
      if (s.got.size === HEARTS.length || s.t <= 0) {
        const win = s.got.size === HEARTS.length;
        s.phase = "idle"; place.gravity = null; place.ceil = null;
        banner({ kicker: ACT[1].kicker, title: win ? "TOUS LES CŒURS !" : `${s.got.size} / 5 CŒURS`, sub: "La plaine glacée en forme de cœur s'appelle Tombaugh Regio.", style: "rank" }, 3500);
        if (win) { sfx("success"); award(600, "Gravité maîtrisée"); }
        refresh();
      }
    }
    if (era === 2 && s.phase === "on") {
      s.power = Math.max(0, s.power - dt * 0.06);
      if (s.power >= 1) { s.phase = "done"; sfx("success"); award(600, "Rue éclairée"); banner({ kicker: ACT[2].kicker, title: "LA RUE S'ALLUME", sub: "Un cycliste produit environ 100 watts : assez pour plusieurs lampes LED.", style: "rank" }, 3500); }
      refresh();
    }
    if (era === 3 && s.phase === "on") {
      BATTERIES.forEach(([x, z], i) => { if (!s.got.has(i) && Math.hypot(px - x, pz - z) < 1.4) { s.got.add(i); sfx("pickup"); award(80, "Batterie"); toast(s.got.size === 3 ? "Les trois batteries ! Retournez à la radio." : `Batterie trouvée : ${s.got.size} / 3`); if (s.got.size === 3) s.carry = 1; refresh(); } });
    }
  });

  const s = st.current, [hx, hz] = W(...HUB);
  return <group>
    <TaskStations era={era} />
    {/* activity hub: a glowing station with its title */}
    <group position={[hx, 0, hz]}>
      <mesh position={[0, 0.05, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[1.6, 2, 40]} /><meshBasicMaterial color="#fde047" /></mesh>
      {era === 0 && <group position={[0, 0.9, 0]}><mesh><sphereGeometry args={[0.9, 20, 14]} /><meshStandardMaterial color="#e5e7eb" metalness={0.6} roughness={0.3} /></mesh><mesh position={[0, 0, 0.75]}><circleGeometry args={[0.4, 20]} /><meshStandardMaterial color="#111827" /></mesh></group>}
      {era === 1 && <mesh position={[0, 0.8, 0]}><icosahedronGeometry args={[0.7, 1]} /><meshStandardMaterial color="#fcd9b6" emissive="#fb923c" emissiveIntensity={0.3} /></mesh>}
      {era === 2 && <group position={[0, 0.6, 0]}>
        {[-0.5, 0.5].map((z) => <mesh key={z} position={[0, 0, z]} rotation-y={Math.PI / 2}><torusGeometry args={[0.38, 0.05, 8, 24]} /><meshStandardMaterial color="#111827" /></mesh>)}
        <mesh position={[0, 0.35, 0]}><boxGeometry args={[0.08, 0.08, 1]} /><meshStandardMaterial color="#16a34a" /></mesh>
      </group>}
      {era === 3 && <mesh position={[0, 0.6, 0]}><boxGeometry args={[1, 0.7, 0.6]} /><meshStandardMaterial color="#374151" emissive={s.phase === "done" ? "#22c55e" : "#000"} emissiveIntensity={1} /></mesh>}
      <Billboard position={[0, 2.6, 0]}>
        <Text font={FONT} fontSize={0.17} color="#fde047" outlineWidth={0.015} outlineColor="#0b1020">{ACT[era].kicker}</Text>
        <Text font={FONT} position={[0, -0.28, 0]} fontSize={0.24} color="#fff" outlineWidth={0.02} outlineColor="#0b1020">{ACT[era].title}  |  E</Text>
        {era === 2 && s.phase === "on" && <Text font={FONT} position={[0, -0.6, 0]} fontSize={0.2} color="#86efac" outlineWidth={0.02} outlineColor="#0b1020">{`Énergie : ${Math.round(s.power * 100)} %`}</Text>}
        {era === 1 && s.phase === "on" && <Text font={FONT} position={[0, -0.6, 0]} fontSize={0.2} color="#fdba74" outlineWidth={0.02} outlineColor="#0b1020">{`${Math.ceil(s.t)} s  |  ${s.got.size} / 5`}</Text>}
      </Billboard>
    </group>
    {era === 0 && (() => { const [x, z] = W(4, 6); return <mesh position={[x, 0.04, z]} rotation-x={-Math.PI / 2}><ringGeometry args={[2.4, 3, 40]} /><meshBasicMaterial color="#ef4444" /></mesh>; })()}
    {era === 1 && s.phase === "on" && HEARTS.map(([x, z, y], i) => !s.got.has(i) && <mesh key={i} position={[ox + x, y, oz + z]}><sphereGeometry args={[0.45, 14, 10]} /><meshStandardMaterial color="#fde4cf" emissive="#fb923c" emissiveIntensity={1.6} /></mesh>)}
    {era === 2 && <StreetLamps ox={ox} oz={oz} on={s.phase === "done" ? 1 : s.power} />}
    {era === 3 && s.phase === "on" && BATTERIES.map(([x, z], i) => !s.got.has(i) && <mesh key={i} position={[ox + x, 0.4, oz + z]}><boxGeometry args={[0.3, 0.5, 0.3]} /><meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={2} /></mesh>)}
  </group>;
}

function StreetLamps({ ox, oz, on }) {
  return [[-6, 0], [6, 0], [-6, 16], [6, 16], [-6, -16], [6, -16]].map(([x, z]) => <group key={`${x}${z}`} position={[ox + x, 0, oz + z]}>
    <mesh position={[0, 2, 0]}><cylinderGeometry args={[0.06, 0.08, 4, 6]} /><meshStandardMaterial color="#374151" /></mesh>
    <mesh position={[0, 4.05, 0]}><sphereGeometry args={[0.22, 12, 8]} /><meshStandardMaterial color="#fef9c3" emissive="#fde047" emissiveIntensity={on * 4} /></mesh>
  </group>);
}
