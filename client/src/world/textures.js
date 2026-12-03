// Procedural PBR textures (generated once on a canvas: no downloads). Each surface gets a colour
// map plus a roughness/bump map so light breaks up the way it does on real stone, asphalt, grass.
import * as THREE from "three";

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const cache = new Map();

function canvas(size = 512) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")];
}
function tex(c, repeat, srgb) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// soft blotches + fine grain on a context (grey values around `base`)
function grain(g, size, base, blotch, fine, alpha = 0.08) {
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < blotch; i++) {
    const r = 10 + rnd() * size * 0.18, x = rnd() * size, y = rnd() * size, v = rnd() > 0.5 ? 255 : 0;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(${v},${v},${v},${alpha})`); grd.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = grd; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const img = g.getImageData(0, 0, size, size), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * fine; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
}

// Builds { map, roughnessMap, bumpMap } for a surface kind
function build(kind) {
  const S = 512;
  const [c, g] = canvas(S), [r, rg] = canvas(S);
  switch (kind) {
    case "tiles": { // polished stone tiles, 4 per texture, dark grout
      grain(g, S, "#2a3140", 60, 18, 0.06);
      grain(rg, S, "#3a3a3a", 40, 30, 0.1); // fairly glossy
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const v = (rnd() - 0.5) * 24;
        g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`;
        g.fillRect(i * S / 2, j * S / 2, S / 2, S / 2);
        // marble veins
        g.strokeStyle = "rgba(200,210,230,0.07)"; g.lineWidth = 1 + rnd() * 2;
        g.beginPath(); let x = i * S / 2 + rnd() * S / 2, y = j * S / 2;
        g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (rnd() - 0.5) * 60; y += S / 16; g.lineTo(x, y); } g.stroke();
      }
      g.fillStyle = "#0a0d14"; rg.fillStyle = "#d0d0d0";
      for (const p of [0, S / 2]) { g.fillRect(p, 0, 4, S); g.fillRect(0, p, S, 4); rg.fillRect(p, 0, 4, S); rg.fillRect(0, p, S, 4); }
      break;
    }
    case "concrete": {
      grain(g, S, "#262c38", 90, 22, 0.07);
      grain(rg, S, "#c8c8c8", 60, 40, 0.12);
      g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 2; // panel joints
      g.strokeRect(1, 1, S - 2, S - 2);
      for (let i = 0; i < 6; i++) { g.fillStyle = "rgba(0,0,0,0.25)"; g.beginPath(); g.arc(S * (0.15 + (i % 3) * 0.35), S * (0.2 + Math.floor(i / 3) * 0.6), 4, 0, 7); g.fill(); }
      break;
    }
    case "asphalt": {
      grain(g, S, "#3b3f44", 120, 60, 0.09);
      grain(rg, S, "#e0e0e0", 50, 50, 0.1);
      for (let i = 0; i < 2200; i++) { const v = 90 + rnd() * 80; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(rnd() * S, rnd() * S, 1.5, 1.5); }
      g.strokeStyle = "rgba(10,10,10,0.55)"; g.lineWidth = 1.2; // cracks
      for (let k = 0; k < 5; k++) { g.beginPath(); let x = rnd() * S, y = rnd() * S; g.moveTo(x, y); for (let n = 0; n < 9; n++) { x += (rnd() - 0.5) * 50; y += (rnd() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
      // oil stains / tyre tracks
      for (const x of [S * 0.3, S * 0.7]) { const grd = g.createLinearGradient(x - 30, 0, x + 30, 0); grd.addColorStop(0, "rgba(0,0,0,0)"); grd.addColorStop(0.5, "rgba(0,0,0,0.18)"); grd.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = grd; g.fillRect(x - 30, 0, 60, S); }
      break;
    }
    case "grass": {
      grain(g, S, "#4d6b3a", 140, 40, 0.12);
      grain(rg, S, "#f0f0f0", 10, 20, 0.05);
      for (let i = 0; i < 9000; i++) {
        const x = rnd() * S, y = rnd() * S, h = 3 + rnd() * 6, v = rnd();
        g.strokeStyle = v > 0.7 ? "rgba(150,170,90,0.5)" : v > 0.35 ? "rgba(60,95,45,0.5)" : "rgba(35,60,30,0.5)";
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y - h); g.stroke();
      }
      break;
    }
    case "pavement": { // sidewalk slabs
      grain(g, S, "#8d8f8a", 70, 26, 0.08);
      grain(rg, S, "#d8d8d8", 40, 30, 0.08);
      g.fillStyle = "rgba(40,40,40,0.6)"; rg.fillStyle = "#ffffff";
      for (let k = 0; k <= 4; k++) { g.fillRect(k * S / 4 - 1, 0, 3, S); g.fillRect(0, k * S / 4 - 1, S, 3); }
      break;
    }
    case "facade": { // building plaster with grime streaks
      grain(g, S, "#b9b3a6", 80, 20, 0.08);
      grain(rg, S, "#e8e8e8", 30, 20, 0.06);
      for (let i = 0; i < 40; i++) { const x = rnd() * S, w = 2 + rnd() * 8; const grd = g.createLinearGradient(0, 0, 0, S); grd.addColorStop(0, "rgba(40,35,30,0.12)"); grd.addColorStop(1, "rgba(40,35,30,0)"); g.fillStyle = grd; g.fillRect(x, 0, w, S * (0.3 + rnd() * 0.7)); }
      break;
    }
    default: grain(g, S, "#808080", 40, 20); grain(rg, S, "#a0a0a0", 20, 20);
  }
  return { c, r };
}

// Material texture set for a kind, repeated `repeat` times. Shared per (kind, repeat).
export function surface(kind, repeat = [1, 1]) {
  const key = `${kind}:${repeat}`;
  if (cache.has(key)) return cache.get(key);
  if (!cache.has(kind)) cache.set(kind, build(kind));
  const { c, r } = cache.get(kind);
  const set = { map: tex(c, repeat, true), roughnessMap: tex(r, repeat, false), bumpMap: tex(c, repeat, false), bumpScale: 0.6 };
  cache.set(key, set);
  return set;
}
