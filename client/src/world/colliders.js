// Axis-aligned boxes (top view, x/z) the player collides with. Rebuilt when doors change.
import { LAYOUT, ROOM_COUNT, exhibitPosition, roomCenterZ } from "@shared/game.js";
import { MUSEUM } from "@shared/museum.js";
import { PROPS } from "./props.js";

// h = height (props are low cover the camera and beam can pass over); walls are infinite.
const box = (cx, cz, w, d, h = Infinity) => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, h });

export function buildColliders(doors) {
  const { roomW: W, roomD: D, wallT: T, doorW } = LAYOUT;
  const totalD = ROOM_COUNT * D;
  const list = [
    box(-W / 2, -totalD / 2, T, totalD + T),   // left wall
    box(W / 2, -totalD / 2, T, totalD + T),    // right wall
    // the atrium in front of the galleries (z 0 → 22), doorway 5 m wide
    box(-15, 11, T, 22 + T), box(15, 11, T, 22 + T), box(0, 22, 30, T),
    box(-(15 + 2.5) / 2, 0, 15 - 2.5, T), box((15 + 2.5) / 2, 0, 15 - 2.5, T),
    box(0, 9, 2.8, 2.8, 1),                    // chronosphere pedestal (jump onto it)
    box(0, -totalD, W, T)                      // end wall
  ];
  const segW = (W - doorW) / 2;
  for (let i = 0; i < ROOM_COUNT - 1; i++) {
    const z = -(i + 1) * D;
    list.push(box(-W / 2 + segW / 2, z, segW, T), box(W / 2 - segW / 2, z, segW, T));
    if (!doors[i]) list.push(box(0, z, doorW, T)); // closed door
  }
  MUSEUM.rooms.forEach((room, r) => {
    room.exhibits.forEach((_, k) => {
      const [x, , z] = exhibitPosition(r, k);
      list.push(box(x, z, 1.3, 1.3, 2));
    });
    if (r < ROOM_COUNT - 1) list.push(box(0, roomCenterZ(r), 1.8, 1.8, 2.2)); // memory core
    for (const p of PROPS[r] || []) {
      if (p.solid === false) continue;
      list.push(box(p.x, roomCenterZ(r) + p.z, p.rot ? Math.max(p.w, p.d) : p.w, p.rot ? Math.max(p.w, p.d) * 0.6 : p.d, p.h));
    }
  });
  return list;
}

// Is a 3D point inside a collider? (used by the camera and the beam)
export function pointBlocked(x, y, z, colliders) {
  for (const b of colliders) if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && y < b.h) return true;
  return false;
}

// Distance along a segment before it hits a collider (or len if clear). Sampled, cheap.
export function segmentClear(ax, ay, az, dx, dy, dz, len, colliders, step = 0.25) {
  for (let t = step; t < len; t += step) {
    if (pointBlocked(ax + dx * t, ay + dy * t, az + dz * t, colliders)) return t - step;
  }
  return len;
}

// Push a circle (player) out of every box it overlaps.
export function resolve(pos, r, colliders) {
  for (const b of colliders) {
    const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
    const dx = pos.x - cx, dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2), push = r - d;
      pos.x += (dx / d) * push; pos.z += (dz / d) * push;
    } else {
      // centre inside the box: exit via the closest side
      const opts = [[b.minX - r - pos.x, 0], [b.maxX + r - pos.x, 0], [0, b.minZ - r - pos.z], [0, b.maxZ + r - pos.z]];
      opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
      pos.x += opts[0][0]; pos.z += opts[0][1];
    }
  }
}
