// Era missions as physical actions instead of quiz panels:
//  tune      a big valve with a sweeping needle: press E when it crosses the green zone
//  sequence  three real levers around the station: pull them in the order of the procedure
//  choice    stays a dialogue decision (it is an ethical choice, not a quiz)
// The result is sent through the same shared action as the panels, so solo and co-op rules are
// unchanged. After three misses on a station, the accessible text panel opens instead.
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Text } from "@react-three/drei";
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { dispatch } from "../net/net.js";
import { EXPEDITIONS, expeditionOrigin } from "@shared/expeditions.js";

const FONT = "/fonts/inter-400.woff";
const LEVER_OFF = [[-1.9, 1.6], [0, 2.3], [1.9, 1.6]];
const st = { needle: 0, pulled: [], misses: {}, flash: 0 };

const progressOf = (era) => useStore.getState().game.expeditions?.[era];
const nextTask = (era) => { const p = progressOf(era); return EXPEDITIONS[era].tasks.find((t) => !p?.tasks.includes(t.id)); };
function needleValue(t) { return (Math.sin(t * (useStore.getState().settings.playStyle === "calm" ? 0.6 : 1)) + 1) / 2 * 9; } // 0..9

function miss(era, task) {
  st.misses[task.id] = (st.misses[task.id] || 0) + 1;
  sfx("glitch", { vol: 0.4 });
  if (st.misses[task.id] >= 3) {
    useStore.getState().showToast("Besoin d'aide ? Voici la version texte de la station.");
    document.exitPointerLock?.();
    useStore.setState({ encounter: { era, taskId: task.id } });
    st.misses[task.id] = 0;
  }
}

export function taskTarget(p, era) {
  const [ox, oz] = expeditionOrigin(era), prog = progressOf(era);
  if (!prog?.started) return null; // talk to the lead first (the usual dialogue)
  const task = nextTask(era);
  if (!task || task.mode === "choice") return null;
  const [tx, tz] = [ox + task.pos[0], oz + task.pos[1]];
  if (task.mode === "tune" && Math.hypot(p.x - tx, p.z - tz) < 2.6) {
    return { type: "task", id: `phys-${task.id}`, label: `Verrouiller la vanne quand l'aiguille passe dans le vert (${task.unit} ${task.target})`, act: () => {
      const v = Math.round(needleValue(performance.now() / 1000));
      if (v === task.target) { sfx("core"); dispatch({ type: "expedition:interact", era, kind: "task", taskId: task.id, value: v }); st.flash = performance.now(); }
      else { useStore.getState().showToast(`Raté : l'aiguille était sur ${v}. Visez le vert (${task.target}).`); miss(era, task); }
    } };
  }
  if (task.mode === "sequence") {
    for (let i = 0; i < 3; i++) {
      const [lx, lz] = [tx + LEVER_OFF[i][0], tz + LEVER_OFF[i][1]];
      if (Math.hypot(p.x - lx, p.z - lz) < 1.2) {
        return { type: "task", id: `phys-${task.id}-${i}`, label: `Abaisser le levier « ${task.symbols[i]} »`, act: () => {
          if (st.pulled.includes(i)) return;
          st.pulled.push(i); sfx("land", { force: 0.7 });
          if (st.pulled.length === 3) {
            const ok = st.pulled.every((v, n) => v === task.sequence[n]);
            if (ok) { sfx("core"); dispatch({ type: "expedition:interact", era, kind: "task", taskId: task.id, value: [...st.pulled] }); }
            else { useStore.getState().showToast("Mauvais ordre : les leviers remontent. Relisez la procédure sur le panneau."); miss(era, task); }
            setTimeout(() => (st.pulled = []), 600);
          }
        } };
      }
    }
  }
  return null;
}

export default function TaskStations({ era }) {
  const needle = useRef(), levers = useRef([]), [ox, oz] = expeditionOrigin(era);
  const game = useStore((s) => s.game.expeditions?.[era]);
  const task = EXPEDITIONS[era].tasks.find((t) => !game?.tasks.includes(t.id));
  useFrame(({ clock }) => {
    if (needle.current) needle.current.rotation.z = Math.PI / 2 - (needleValue(performance.now() / 1000) / 9) * Math.PI;
    levers.current.forEach((l, i) => { if (l) l.rotation.x = st.pulled.includes(i) ? 0.9 : -0.6; });
    void clock;
  });
  if (!task || task.mode === "choice" || !game?.started) return null;
  const [tx, tz] = [ox + task.pos[0], oz + task.pos[1]];
  if (task.mode === "tune") {
    const zone = Math.PI / 2 - (task.target / 9) * Math.PI;
    return <group position={[tx, 2.6, tz + 0.8]}>
      <mesh><circleGeometry args={[0.9, 40]} /><meshStandardMaterial color="#0f172a" /></mesh>
      <mesh position={[0, 0, 0.01]}><ringGeometry args={[0.55, 0.85, 12, 1, zone - 0.09, 0.18]} /><meshBasicMaterial color="#22c55e" /></mesh>
      {Array.from({ length: 10 }, (_, n) => { const a = Math.PI / 2 - (n / 9) * Math.PI; return <Text key={n} font={FONT} position={[Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0.02]} fontSize={0.12} color={n === task.target ? "#4ade80" : "#cbd5e1"}>{String(n)}</Text>; })}
      <group ref={needle} position={[0, 0, 0.03]}><mesh position={[0.3, 0, 0]}><boxGeometry args={[0.6, 0.04, 0.02]} /><meshBasicMaterial color="#f43f5e" /></mesh></group>
      <Billboard position={[0, 1.3, 0]}><Text font={FONT} fontSize={0.16} color="#fde68a" outlineWidth={0.014} outlineColor="#0b1020">E QUAND L'AIGUILLE EST DANS LE VERT</Text></Billboard>
    </group>;
  }
  return <group>
    {LEVER_OFF.map(([x, z], i) => <group key={i} position={[tx + x, 0, tz + z]}>
      <mesh position={[0, 0.5, 0]}><boxGeometry args={[0.5, 1, 0.4]} /><meshStandardMaterial color="#334155" /></mesh>
      <group ref={(el) => (levers.current[i] = el)} position={[0, 1, 0]}><mesh position={[0, 0.4, 0]}><cylinderGeometry args={[0.04, 0.04, 0.8, 6]} /><meshStandardMaterial color="#e5e7eb" metalness={0.8} /></mesh><mesh position={[0, 0.82, 0]}><sphereGeometry args={[0.09, 10, 8]} /><meshStandardMaterial color="#ef4444" /></mesh></group>
      <Billboard position={[0, 2.2, 0]}><Text font={FONT} fontSize={0.18} color="#fff" outlineWidth={0.016} outlineColor="#0b1020">{task.symbols[i].toUpperCase()}</Text></Billboard>
    </group>)}
    <Billboard position={[tx, 3.4, tz]}><Text font={FONT} fontSize={0.17} color="#fde68a" outlineWidth={0.016} outlineColor="#0b1020" maxWidth={6} textAlign="center">{`PROCÉDURE : ${(task.clue.split(":").slice(1).join(":").trim() || task.clue).replace(/→/g, ">")}`}</Text></Billboard>
  </group>;
}
