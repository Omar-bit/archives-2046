// Things the chrono-beam can hit. Components register while mounted and keep `pos` current.
//   id -> { pos: THREE.Vector3 (world), radius, label, enabled: () => bool, hit: () => void }
export const targets = new Map();

export function registerTarget(id, t) {
  targets.set(id, t);
  return () => { if (targets.get(id) === t) targets.delete(id); };
}

// Mutable beam effect, written by the Player when firing, read by <Beam/>.
export const beamFx = { active: false, from: [0, 0, 0], to: [0, 0, 0], age: 0, hit: false };

// Local player position (written by the Player each frame) for proximity effects.
export const playerPos = { x: 0, z: 16, y: 0 };
