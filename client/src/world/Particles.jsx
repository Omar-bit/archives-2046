// Pooled particles, one draw call each: soft dust puffs (footsteps, landings, dodge rolls),
// glowing sparks (beam impacts, drone hits) and solid debris chunks that fall, bounce on the
// ground and tumble (destroyed drones). Fire-and-forget API, cosmetic only, local only.
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "../state/store.js";

const DUST = 160, SPARK = 120, CHUNK = 48;
const dust = Array.from({ length: DUST }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0.3, g: 0 }));
const sparks = Array.from({ length: SPARK }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3() }));
const chunks = Array.from({ length: CHUNK }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 0.1, floor: 0 }));
let di = 0, si = 0, ci = 0;
const reduced = () => useStore.getState().settings.reducedMotion;

// soft ground dust: n puffs around (x, y, z), spreading outwards
export function puff(x, y, z, n = 6, { spread = 1.2, size = 0.35, up = 0.6, life = 0.9, color } = {}) {
  if (reduced()) n = Math.ceil(n / 3);
  for (let k = 0; k < n; k++) {
    const d = dust[di++ % DUST], a = Math.random() * Math.PI * 2, sp = spread * (0.4 + Math.random() * 0.6);
    d.p.set(x + Math.cos(a) * 0.15, y + 0.05, z + Math.sin(a) * 0.15);
    d.v.set(Math.cos(a) * sp, up * (0.5 + Math.random()), Math.sin(a) * sp);
    d.life = d.max = life * (0.7 + Math.random() * 0.6); d.s = size * (0.7 + Math.random() * 0.6); d.g = 0.6;
    d.c = color;
  }
}

// bright sparks flying from an impact
export function sparkBurst(x, y, z, n = 14, force = 6) {
  if (reduced()) n = Math.ceil(n / 3);
  for (let k = 0; k < n; k++) {
    const s = sparks[si++ % SPARK];
    s.p.set(x, y, z);
    s.v.set(Math.random() - 0.5, Math.random() * 0.8 - 0.1, Math.random() - 0.5).normalize().multiplyScalar(force * (0.4 + Math.random() * 0.8));
    s.life = s.max = 0.35 + Math.random() * 0.4;
  }
}

// solid pieces that fall, bounce and settle (destroyed machines)
export function debris(x, y, z, n = 8, floor = 0) {
  for (let k = 0; k < n; k++) {
    const c = chunks[ci++ % CHUNK];
    c.p.set(x, y, z);
    c.v.set((Math.random() - 0.5) * 7, 2 + Math.random() * 5, (Math.random() - 0.5) * 7);
    c.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    c.life = 3.5 + Math.random() * 2; c.s = 0.06 + Math.random() * 0.12; c.floor = floor;
  }
  sparkBurst(x, y, z, 22, 8);
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), col = new THREE.Color();

export default function Particles() {
  const dustM = useRef(), sparkM = useRef(), chunkM = useRef();
  const dustMat = useMemo(() => {
    // soft round sprite, generated (no texture to download)
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.5, "rgba(255,255,255,0.45)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.5 });
  }, []);
  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    if (dustM.current) {
      let n = 0;
      for (const d of dust) {
        if (d.life <= 0) continue;
        d.life -= dt;
        d.v.multiplyScalar(1 - 2.5 * dt); d.v.y -= d.g * dt;
        d.p.addScaledVector(d.v, dt);
        const k = d.life / d.max, s = d.s * (1.8 - k);
        q.copy(camera.quaternion); sc.setScalar(s);
        m4.compose(d.p, q, sc);
        dustM.current.setMatrixAt(n, m4);
        dustM.current.setColorAt(n, col.set(d.c || "#d6cfc2").multiplyScalar(0.4 + k * 0.6));
        n++;
      }
      dustM.current.count = n;
      dustM.current.instanceMatrix.needsUpdate = true;
      if (dustM.current.instanceColor) dustM.current.instanceColor.needsUpdate = true;
    }
    if (sparkM.current) {
      let n = 0;
      for (const s of sparks) {
        if (s.life <= 0) continue;
        s.life -= dt; s.v.y -= 14 * dt; s.p.addScaledVector(s.v, dt);
        if (s.p.y < 0.02) { s.p.y = 0.02; s.v.y *= -0.35; s.v.x *= 0.6; s.v.z *= 0.6; }
        const k = s.life / s.max;
        // stretched along the velocity, like a hot streak
        q.setFromUnitVectors(UP, tmpV.copy(s.v).normalize());
        sc.set(0.03 * k + 0.01, Math.min(0.5, s.v.length() * 0.03) + 0.04, 0.03 * k + 0.01);
        m4.compose(s.p, q, sc);
        sparkM.current.setMatrixAt(n++, m4);
      }
      sparkM.current.count = n;
      sparkM.current.instanceMatrix.needsUpdate = true;
    }
    if (chunkM.current) {
      let n = 0;
      for (const c of chunks) {
        if (c.life <= 0) continue;
        c.life -= dt;
        c.v.y -= 18 * dt; c.p.addScaledVector(c.v, dt);
        if (c.p.y < c.floor + c.s) { // bounce, lose energy, slide, settle
          c.p.y = c.floor + c.s; c.v.y = Math.abs(c.v.y) > 1.2 ? -c.v.y * 0.38 : 0;
          c.v.x *= 0.72; c.v.z *= 0.72; c.w.multiplyScalar(0.6);
        }
        c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
        q.setFromEuler(c.r); sc.setScalar(c.s * Math.min(1, c.life * 2));
        m4.compose(c.p, q, sc);
        chunkM.current.setMatrixAt(n++, m4);
      }
      chunkM.current.count = n;
      chunkM.current.instanceMatrix.needsUpdate = true;
    }
  });
  return <group>
    <instancedMesh ref={dustM} args={[undefined, undefined, DUST]} frustumCulled={false} material={dustMat}>
      <planeGeometry args={[1, 1]} />
    </instancedMesh>
    <instancedMesh ref={sparkM} args={[undefined, undefined, SPARK]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#ffd27a" toneMapped={false} />
    </instancedMesh>
    <instancedMesh ref={chunkM} args={[undefined, undefined, CHUNK]} frustumCulled={false} castShadow>
      <boxGeometry args={[1.4, 0.7, 1]} />
      <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.35} />
    </instancedMesh>
  </group>;
}

const UP = new THREE.Vector3(0, 1, 0), tmpV = new THREE.Vector3();
