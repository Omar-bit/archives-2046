// Procedural skeletal animation for the imported characters (the GLB files ship without clips).
// Poses are written as rotations around the CHARACTER's own axes (x = across the body, y = up,
// z = forward), converted to each bone's parent space from the rest pose, so the same code works
// whatever the bones' local axes are.
//   idle: breathing, weight shifts from one leg to the other, small fidgets, head follows you
//   talk: the head nods with the words, hands gesture with the rhythm of the speech
//   walk: hips bob and turn, legs swing with knee bend, arms counter-swing, feet roll
import * as THREE from "three";

const BONES = ["Hips", "Abdomen", "Torso", "Chest", "Neck", "Head", "Shoulder.L", "Shoulder.R", "UpperArm.L", "UpperArm.R", "LowerArm.L", "LowerArm.R", "Hand.L", "Hand.R", "UpperLeg.L", "UpperLeg.R", "LowerLeg.L", "LowerLeg.R", "Foot.L", "Foot.R"];
const e = new THREE.Euler(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

// Call once on the cloned model, after the arms were relaxed out of the T-pose.
export function makeRig(root) {
  root.updateMatrixWorld(true);
  const rootInv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const rig = {};
  root.traverse((o) => {
    if (!o.isBone) return;
    const key = o.name.replace(/[._]/g, "");
    const name = BONES.find((b) => b.replace(".", "") === key);
    if (!name || rig[name]) return;
    const parentQ = rootInv.clone().multiply(o.parent.getWorldQuaternion(new THREE.Quaternion())); // root -> parent (rest)
    rig[name] = { bone: o, rest: o.quaternion.clone(), parentQ, parentQInv: parentQ.clone().invert(), restPos: o.position.clone() };
  });
  return rig.Hips ? rig : null;
}

// Rotate a bone by (x, y, z) radians around the character's axes, on top of its rest pose.
function pose(r, x = 0, y = 0, z = 0) {
  if (!r) return;
  e.set(x, y, z, "YXZ");
  qa.setFromEuler(e);
  qb.copy(r.parentQInv).multiply(qa).multiply(r.parentQ); // root-space rotation -> parent space
  r.bone.quaternion.copy(qb).multiply(r.rest);
}

const smooth = (cur, want, k) => cur + (want - cur) * k;

// s: { t, dt, walk (m/s), talk 0..1 (mouth/speech energy), talking (bool), lookYaw, lookPitch,
//      seed, reduced, scale (model scale, for the hips bob in model units) }
export function animateRig(rig, st, s) {
  if (!rig) return;
  const k = Math.min(1, s.dt * 6);
  const walk = s.reduced ? 0 : Math.min(1, s.walk / 1.6);
  st.walk = smooth(st.walk || 0, walk, k);
  st.talk = smooth(st.talk || 0, s.talking ? 1 : 0, Math.min(1, s.dt * 3));
  const W = st.walk, T = st.talk;
  const t = s.reduced ? 0 : s.t, seed = s.seed || 0;
  st.phase = (st.phase || 0) + s.dt * (2.2 + s.walk * 2.6) * (W > 0.02 ? 1 : 0);
  const ph = st.phase, sw = Math.sin(ph), cw = Math.cos(ph);

  // idle life: breathing + slow weight shift + a fidget every few seconds
  const breath = Math.sin(t * 1.6 + seed) * 0.025;
  const shift = Math.sin(t * 0.35 + seed * 3) * (1 - W);
  const fidget = Math.max(0, Math.sin(t * 0.23 + seed * 7) - 0.92) * 8; // short bursts
  // head: looks at the player when close (lookYaw / lookPitch, clamped), nods while talking
  st.lookYaw = smooth(st.lookYaw || 0, THREE.MathUtils.clamp(s.lookYaw || 0, -0.9, 0.9), Math.min(1, s.dt * 4));
  st.lookPitch = smooth(st.lookPitch || 0, THREE.MathUtils.clamp(s.lookPitch || 0, -0.35, 0.3), Math.min(1, s.dt * 4));
  const nod = T * (Math.sin(t * 5.3) * 0.05 + s.talk * 0.07);

  // hips: bob + sway when walking, weight shift when idle
  if (rig.Hips) {
    const hp = rig.Hips;
    hp.bone.position.copy(hp.restPos);
    pose(hp, 0, sw * 0.12 * W, shift * 0.035 + cw * 0.05 * W);
  }
  pose(rig.Abdomen, breath * 0.5 - 0.04 * W, -sw * 0.06 * W, -shift * 0.02);
  pose(rig.Chest, breath - T * 0.03, -sw * 0.08 * W + st.lookYaw * 0.15, -shift * 0.02);
  pose(rig.Neck, st.lookPitch * 0.4, st.lookYaw * 0.35, 0);
  pose(rig.Head, st.lookPitch * 0.6 + nod - 0.03 * W, st.lookYaw * 0.5 + fidget * 0.15, Math.sin(t * 0.5 + seed) * 0.03 * (1 - W));

  // legs: swing + knee bend + foot roll when walking; one knee softens with the weight shift
  for (const [side, sign] of [["L", 1], ["R", -1]]) {
    const swing = sign * sw * 0.5 * W;
    const knee = Math.max(0, sign * cw) * 0.85 * W + (sign * shift > 0 ? 0 : Math.abs(shift) * 0.12);
    pose(rig[`UpperLeg.${side}`], -swing - knee * 0.35, 0, 0);
    pose(rig[`LowerLeg.${side}`], knee, 0, 0);
    pose(rig[`Foot.${side}`], -knee * 0.4 + swing * 0.4, 0, 0);
  }

  // arms: counter-swing when walking; talking hands rise and gesture with the speech rhythm
  for (const [side, sign] of [["L", 1], ["R", -1]]) {
    const g = T * (0.35 + Math.sin(t * (side === "L" ? 2.1 : 2.7) + seed) * 0.15 + s.talk * 0.2);
    const lead = side === "R" ? 1 : 0.6; // the right hand talks more
    pose(rig[`UpperArm.${side}`], sign * sw * 0.45 * W - g * 0.3 * lead, 0, sign * (0.05 + g * 0.12 * lead));
    pose(rig[`LowerArm.${side}`], -(0.15 + 0.25 * W + g * 0.9 * lead), sign * g * 0.25 * lead, 0);
    pose(rig[`Hand.${side}`], -g * 0.3 * Math.sin(t * 4 + seed), 0, sign * g * 0.35);
  }
}
