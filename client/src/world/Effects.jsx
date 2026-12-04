// Post-processing = the "fading memory" look. Unrestored rooms are desaturated and noisy;
// the 2033 collapse adds red chromatic glitching. Respects reduced-motion.
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { EffectComposer, Bloom, Vignette, HueSaturation, Noise, ChromaticAberration, N8AO, SMAA, ToneMapping, BrightnessContrast, DepthOfField } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { ROOM_COUNT } from "@shared/game.js";
import { MUSEUM } from "@shared/museum.js";
import { useStore } from "../state/store.js";

const offset = new THREE.Vector2(0, 0);

export default function Effects() {
  const sat = useRef(), noise = useRef();
  const high = useStore((s) => s.settings.quality !== "low");
  const era = useStore((s) => s.escale ? -1 : s.expedition);
  const cur = useRef(-0.7);
  const talkFocus = useStore((s) => s.npcChat?.focus);
  useFrame(({ clock }, dt) => {
    const { game, currentRoom, alert, settings, escale } = useStore.getState(), expedition = escale ? -1 : useStore.getState().expedition;
    // colour comes back as memories are revived; fully once the core is restored
    const exhibits = MUSEUM.rooms[currentRoom]?.exhibits || [];
    const revived = exhibits.length ? exhibits.filter((e) => game.revived[e.id]).length / exhibits.length : 0;
    const lit = currentRoom === ROOM_COUNT - 1 || game.rooms[currentRoom]?.restored;
    const target = expedition != null ? 0.18 : lit ? 0.1 : -0.55 + revived * 0.45;
    cur.current += (target - cur.current) * Math.min(1, dt * 1.5);
    if (sat.current) sat.current.saturation = cur.current;
    if (noise.current) noise.current.blendMode.opacity.value = settings.reducedMotion || expedition != null ? 0 : (lit ? 0.04 : 0.22) + alert * 0.2;
    // a hit splits the colours for a moment (the shield flickers)
    const hurt = Math.max(0, 1 - (performance.now() - (useStore.getState().hurtAt || 0)) / 350);
    const g = settings.reducedMotion ? 0 : alert * (0.004 + Math.max(0, Math.sin(clock.elapsedTime * 17)) * 0.008) + hurt * 0.006;
    offset.set(g, g * 0.6);
  });
  return (
    // Film-like pipeline: ambient occlusion (contact shadows in every corner), bloom on bright
    // sources, AgX tone mapping (natural highlight roll-off), a light grade, SMAA edges.
    <EffectComposer multisampling={0} key={`${high ? "hq" : "lq"}${talkFocus ? "-talk" : ""}`}>
      {high && <N8AO aoRadius={era == null ? 1.2 : 2.5} distanceFalloff={1} intensity={era == null ? 2.2 : 3} quality="performance" halfRes />}
      {high && talkFocus && <DepthOfField target={talkFocus} focalLength={0.012} bokehScale={5} height={480} />}
      <Bloom intensity={era == null ? 0.9 : 0.45} luminanceThreshold={era == null ? 0.7 : 0.9} luminanceSmoothing={0.2} mipmapBlur />
      <HueSaturation ref={sat} saturation={-0.7} />
      <ChromaticAberration offset={offset} radialModulation={false} modulationOffset={0} />
      <Noise ref={noise} premultiply blendFunction={BlendFunction.SCREEN} opacity={0.2} />
      <Vignette eskil={false} offset={0.25} darkness={0.7} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <BrightnessContrast brightness={era == null ? 0.02 : -0.02} contrast={era == null ? 0.08 : 0.18} />
      {high && <SMAA />}
    </EffectComposer>
  );
}
