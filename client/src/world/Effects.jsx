// Post-processing = the "fading memory" look. Unrestored rooms are desaturated and noisy;
// the 2033 collapse adds red chromatic glitching. Respects reduced-motion.
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { EffectComposer, Bloom, Vignette, HueSaturation, Noise, ChromaticAberration } from "@react-three/postprocessing";
import { BlendFunction } from "postprocessing";
import * as THREE from "three";
import { ROOM_COUNT } from "@shared/game.js";
import { MUSEUM } from "@shared/museum.js";
import { useStore } from "../state/store.js";

const offset = new THREE.Vector2(0, 0);

export default function Effects() {
  const sat = useRef(), noise = useRef();
  const cur = useRef(-0.7);
  useFrame(({ clock }, dt) => {
    const { game, currentRoom, alert, settings, expedition } = useStore.getState();
    // colour comes back as memories are revived; fully once the core is restored
    const exhibits = MUSEUM.rooms[currentRoom]?.exhibits || [];
    const revived = exhibits.length ? exhibits.filter((e) => game.revived[e.id]).length / exhibits.length : 0;
    const lit = currentRoom === ROOM_COUNT - 1 || game.rooms[currentRoom]?.restored;
    const target = expedition != null ? 0.06 : lit ? 0.1 : -0.55 + revived * 0.45;
    cur.current += (target - cur.current) * Math.min(1, dt * 1.5);
    if (sat.current) sat.current.saturation = cur.current;
    if (noise.current) noise.current.blendMode.opacity.value = settings.reducedMotion || expedition != null ? 0 : (lit ? 0.04 : 0.22) + alert * 0.2;
    const g = settings.reducedMotion ? 0 : alert * (0.004 + Math.max(0, Math.sin(clock.elapsedTime * 17)) * 0.008);
    offset.set(g, g * 0.6);
  });
  return (
    <EffectComposer multisampling={0}>
      <Bloom intensity={0.9} luminanceThreshold={0.55} luminanceSmoothing={0.2} mipmapBlur />
      <HueSaturation ref={sat} saturation={-0.7} />
      <ChromaticAberration offset={offset} radialModulation={false} modulationOffset={0} />
      <Noise ref={noise} premultiply blendFunction={BlendFunction.SCREEN} opacity={0.2} />
      <Vignette eskil={false} offset={0.25} darkness={0.75} />
    </EffectComposer>
  );
}
