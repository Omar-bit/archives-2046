// Axis-aligned boxes (top view, x/z) the player collides with. Rebuilt when doors change.
import { LAYOUT, ROOM_COUNT, exhibitPosition, roomCenterZ } from "@shared/game.js";
import { MUSEUM } from "@shared/museum.js";

const box = (cx, cz, w, d) => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export function buildColliders(doors) {
  const { roomW: W, roomD: D, wallT: T, doorW } = LAYOUT;
  const totalD = ROOM_COUNT * D;
  const list = [
    box(-W / 2, -totalD / 2, T, totalD + T),   // left wall
    box(W / 2, -totalD / 2, T, totalD + T),    // right wall
    box(0, 0, W, T),                           // entrance wall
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
      list.push(box(x, z, 1.3, 1.3));
    });
    if (r < ROOM_COUNT - 1) list.push(box(0, roomCenterZ(r), 1.8, 1.8)); // memory core
  });
  return list;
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
