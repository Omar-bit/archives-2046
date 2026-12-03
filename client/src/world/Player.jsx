// Third-person player: over-the-shoulder camera, visible avatar, chrono-beam.
// Keyboard uses physical keys (AZERTY & QWERTY), mouse (pointer lock or drag), touch joystick,
// and arrow keys for keyboard-only players. Aim assist makes the beam usable without a mouse.
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { LAYOUT, ROOM_COUNT, exhibitPosition, roomCenterZ, roomIndexAtZ, PUZZLE_SPOTS, spotWorld } from "@shared/game.js";
import { MUSEUM, ENDINGS } from "@shared/museum.js";
import { input } from "../state/input.js";
import { useStore } from "../state/store.js";
import { buildColliders, resolve, segmentClear } from "./colliders.js";
import { dispatch, onEnterRoom, sendMove, localTick } from "../net/net.js";
import { Body, MUZZLE } from "./Body.jsx";
import { targets, beamFx, playerPos } from "./targets.js";
import { EXPEDITIONS, expeditionPoint } from "@shared/expeditions.js";
import { expeditionColliders, expeditionTarget } from "./Expedition.jsx";

const WALK = 4.2, RUN = 7, TURN = 2.2, SENS = 0.0022;
const CAM_DIST = 4.4, SHOULDER = 0.85, HEAD = 2.05;
const FIRE_COOLDOWN = 0.28, RANGE = 32;
const ASSIST_MOUSE = THREE.MathUtils.degToRad(4), ASSIST_KEYS = THREE.MathUtils.degToRad(16);

// Player-frame hooks (puzzles that react to where the player stands)
export const frameHooks = new Set();

const dir = new THREE.Vector3(), right = new THREE.Vector3(), head = new THREE.Vector3();
const camTarget = new THREE.Vector3(), tmp = new THREE.Vector3(), muzzle = new THREE.Vector3();

export default function Player() {
  const { camera, gl } = useThree();
  const pos = useRef({ x: 0, z: -4 });
  const yaw = useRef(0), pitch = useRef(-0.12);
  const colliders = useRef({ key: "", list: [] });
  const roomRef = useRef(0);
  const avatar = useRef();
  const cooldown = useRef(0), lastAimKeys = useRef(false), walkT = useRef(0);
  const lastEra = useRef(undefined);
  const color = useStore((s) => s.players[s.myId]?.color || "#38bdf8");
  if (import.meta.env.DEV || location.search.includes("debug")) window.__a2046 = { pos: pos.current, yaw, pitch, store: useStore, dispatch };

  // Keyboard + mouse wiring
  useEffect(() => {
    const el = gl.domElement;
    const uiOpen = () => uiBlocking(useStore.getState());
    const down = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (uiOpen()) return;
      input.keys.add(e.code);
      if (e.code === "KeyE" || e.code === "Enter") input.interact = true;
      if (e.code === "KeyF" || e.code === "Space") { input.fire = true; input.fireFromKeys = true; }
      if (e.code === "KeyH") useStore.setState((s) => ({ showHelp: !s.showHelp }));
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    };
    const up = (e) => input.keys.delete(e.code);
    const blur = () => input.keys.clear();

    let dragging = false;
    const mdown = (e) => {
      if (e.pointerType === "touch") return; // touch handled by HUD
      if (document.pointerLockElement === el && e.button === 0) { input.fire = true; input.fireFromKeys = false; return; }
      dragging = true;
      if (!document.pointerLockElement) el.requestPointerLock?.()?.catch?.(() => {});
    };
    const mup = () => { dragging = false; };
    const mmove = (e) => {
      if (document.pointerLockElement === el || dragging) {
        input.lookDX += e.movementX; input.lookDY += e.movementY;
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    el.addEventListener("pointerdown", mdown);
    window.addEventListener("pointerup", mup);
    window.addEventListener("pointermove", mmove);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      el.removeEventListener("pointerdown", mdown);
      window.removeEventListener("pointerup", mup);
      window.removeEventListener("pointermove", mmove);
    };
  }, [gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const state = useStore.getState();
    const k = input.keys;
    const blocked = uiBlocking(state);

    if (input.respawn) {
      input.respawn = false;
      pos.current.x = 0; pos.current.z = -4; yaw.current = 0; pitch.current = -0.12;
      lastEra.current = undefined;
    }

    if (lastEra.current !== state.expedition) {
      const previous = lastEra.current;
      lastEra.current = state.expedition;
      const spawn = state.expedition == null ? [-3, roomCenterZ(previous ?? state.currentRoom) + 11] /* beside the portal, not in front of it */ : expeditionPoint(state.expedition, [0, 22]);
      pos.current.x = spawn[0]; pos.current.z = spawn[1];
      yaw.current = 0; pitch.current = -0.12;
      input.keys.clear(); input.joyX = input.joyY = 0;
      useStore.setState({ nearTarget: null, aimTarget: null });
    }

    // Rebuild colliders only when doors change
    const key = `${state.expedition}:${state.game.doors.join()}`;
    if (colliders.current.key !== key) colliders.current = { key, list: state.expedition == null ? buildColliders(state.game.doors) : expeditionColliders(state.expedition) };
    const list = colliders.current.list;

    // Look
    yaw.current -= input.lookDX * SENS;
    pitch.current -= input.lookDY * SENS;
    input.lookDX = input.lookDY = 0;
    if (k.has("ArrowLeft")) yaw.current += TURN * dt;
    if (k.has("ArrowRight")) yaw.current -= TURN * dt;
    if (k.has("PageUp")) pitch.current += TURN * 0.5 * dt;
    if (k.has("PageDown")) pitch.current -= TURN * 0.5 * dt;
    pitch.current = Math.max(-0.75, Math.min(0.85, pitch.current));

    // Move relative to the camera (KeyW/A/S/D are physical positions → Z/Q/S/D on AZERTY)
    let f = 0, s = 0;
    if (!blocked) {
      if (k.has("KeyW") || k.has("ArrowUp")) f += 1;
      if (k.has("KeyS") || k.has("ArrowDown")) f -= 1;
      if (k.has("KeyA")) s -= 1;
      if (k.has("KeyD")) s += 1;
      f += -input.joyY; s += input.joyX;
    }
    const len = Math.hypot(f, s);
    if (len > 1) { f /= len; s /= len; }
    const speed = (k.has("ShiftLeft") || k.has("ShiftRight") ? RUN : WALK) * dt;
    const sin = Math.sin(yaw.current), cos = Math.cos(yaw.current);
    const p = pos.current;
    // axis-separated moves = smooth sliding along walls
    p.x += (-sin * f + cos * s) * speed; resolve(p, LAYOUT.playerR, list);
    p.z += (-cos * f - sin * s) * speed; resolve(p, LAYOUT.playerR, list);
    playerPos.x = p.x; playerPos.z = p.z;

    // Avatar: faces where the camera looks, light walk sway (none with reduced motion)
    const reduced = state.settings.reducedMotion;
    if (len > 0.1) walkT.current += dt * (speed / dt) * 1.6;
    if (avatar.current) {
      avatar.current.position.set(p.x, 0, p.z);
      avatar.current.rotation.y = yaw.current;
      const sway = reduced || len < 0.1 ? 0 : Math.sin(walkT.current) * 0.35;
      const l = avatar.current.getObjectByName("legL"), r = avatar.current.getObjectByName("legR");
      if (l) l.rotation.x = sway;
      if (r) r.rotation.x = -sway;
    }

    // Over-the-shoulder camera, pulled in when a wall is behind the player
    dir.set(-sin * Math.cos(pitch.current), Math.sin(pitch.current), -cos * Math.cos(pitch.current));
    right.set(cos, 0, -sin);
    head.set(p.x, HEAD, p.z);
    tmp.copy(dir).multiplyScalar(-CAM_DIST).addScaledVector(right, SHOULDER);
    const want = tmp.length();
    tmp.normalize();
    const clear = Math.max(0.35, segmentClear(head.x, head.y, head.z, tmp.x, tmp.y, tmp.z, want, list, 0.15) - 0.2);
    camera.position.copy(head).addScaledVector(tmp, Math.min(want, clear));
    camera.position.y = Math.max(0.35, Math.min(state.expedition == null ? LAYOUT.roomH - 0.25 : 20, camera.position.y));
    camTarget.copy(head).addScaledVector(dir, 12).addScaledVector(right, SHOULDER * 0.6);
    camera.lookAt(camTarget);
    if (avatar.current) {
      // fade the avatar when the camera is squeezed against it
      const near = camera.position.distanceTo(head) < 1.1;
      avatar.current.traverse((o) => { if (o.material) o.material.opacity = near ? 0.25 : 1; });
    }

    // Room tracking
    const room = state.expedition ?? roomIndexAtZ(p.z);
    if (room !== roomRef.current) {
      roomRef.current = room;
      useStore.setState({ currentRoom: room });
      onEnterRoom(room);
    }
    for (const hook of frameHooks) hook(p, room, state);
    if (state.expedition == null) localTick(p.x, p.z, room);

    // What the beam would hit (crosshair ray from the camera, with aim assist)
    camera.getWorldDirection(tmp);
    muzzle.copy(MUZZLE).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw.current).add(tmp.set(p.x, 0, p.z));
    camera.getWorldDirection(tmp);
    const aim = findAimTarget(camera.position, tmp, muzzle, list, lastAimKeys.current ? ASSIST_KEYS : ASSIST_MOUSE);
    if ((state.aimTarget?.id ?? null) !== (aim?.id ?? null)) {
      useStore.setState({ aimTarget: aim ? { id: aim.id, label: aim.t.label } : null });
    }

    // Fire the chrono-beam
    cooldown.current = Math.max(0, cooldown.current - dt);
    if (input.fire) {
      const fromKeys = input.fireFromKeys;
      input.fire = false;
      lastAimKeys.current = fromKeys;
      if (!blocked && cooldown.current === 0) {
        cooldown.current = FIRE_COOLDOWN;
        // keyboard/touch fire uses the wider assist cone
        const shot = fromKeys ? findAimTarget(camera.position, tmp, muzzle, list, ASSIST_KEYS) : aim;
        beamFx.from = muzzle.toArray();
        if (shot) {
          beamFx.to = shot.t.pos.toArray();
          beamFx.hit = true;
          shot.t.hit();
        } else {
          const d = segmentClear(camera.position.x, camera.position.y, camera.position.z, tmp.x, tmp.y, tmp.z, RANGE, list, 0.3);
          beamFx.to = camera.position.clone().addScaledVector(tmp, d).toArray();
          beamFx.hit = false;
        }
        beamFx.age = 0; beamFx.active = true;
      }
    }

    // Find what the player stands near / faces (E to interact)
    const target = state.expedition == null ? findTarget(p, yaw.current, room, state.game) : expeditionTarget(p, state.expedition, yaw.current);
    const prev = state.nearTarget;
    const tk = (t) => (t ? `${t.type}:${t.id}` : null);
    if (tk(prev) !== tk(target)) useStore.setState({ nearTarget: target });

    if (input.interact) {
      input.interact = false;
      if (blocked) { /* a modal owns the keyboard */ }
      else if (target?.type === "encounter") {
        document.exitPointerLock?.();
        useStore.setState({ encounter: { era: target.era, npc: target.npc, taskId: target.taskId } });
      } else if (target?.type === "portal") {
        useStore.setState({ expedition: target.roomIndex });
        useStore.getState().say(EXPEDITIONS[target.roomIndex].intro, "Votre mission");
      } else if (target?.type === "return") {
        useStore.setState({ expedition: null });
      } else if (target?.type === "exhibit") {
        document.exitPointerLock?.();
        useStore.setState({ plaque: target.exhibit });
      } else if (target?.type === "core") {
        dispatch({ type: "core:restore", roomIndex: target.roomIndex });
      } else if (target?.type === "panel") {
        document.exitPointerLock?.();
        useStore.setState({ puzzlePanel: { room: target.roomIndex, at: target.id.startsWith("core") ? "core" : target.id } });
      }
    }

    sendMove(p.x, p.z, yaw.current, room);
  });

  return <Body ref={avatar} color={color} />;
}

// Any modal that should freeze movement and interaction
export const uiBlocking = (s) => !!(s.encounter || s.plaque || s.game.pendingBeat || s.endingOpen || s.puzzlePanel != null);

// Ray from the camera; direct hits win, else the target closest to the crosshair within the cone.
// The beam must also reach the target from the device without passing through a wall/prop.
function findAimTarget(origin, dirN, from, colliders, cone) {
  let best = null, bestScore = Infinity;
  for (const [id, t] of targets) {
    if (!t.enabled()) continue;
    const vx = t.pos.x - origin.x, vy = t.pos.y - origin.y, vz = t.pos.z - origin.z;
    const along = vx * dirN.x + vy * dirN.y + vz * dirN.z;
    if (along < 0.5 || along > RANGE) continue;
    const px = vx - dirN.x * along, py = vy - dirN.y * along, pz = vz - dirN.z * along;
    const off = Math.hypot(px, py, pz);
    const direct = off < t.radius;
    const angle = Math.atan2(Math.max(0, off - t.radius), along);
    if (!direct && angle > cone) continue;
    const score = direct ? along * 0.001 : angle * 100 + along * 0.01;
    if (score >= bestScore) continue;
    const dx = t.pos.x - from.x, dy = t.pos.y - from.y, dz = t.pos.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    const reach = segmentClear(from.x, from.y, from.z, dx / dist, dy / dist, dz / dist, dist, colliders, 0.3);
    if (reach < dist - t.radius - 0.9) continue; // something in the way
    best = { id, t }; bestScore = score;
  }
  return best;
}

function findTarget(p, yaw, room, game) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let best = null, bestScore = Infinity;
  const consider = (x, z, maxD, t) => {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d > maxD) return;
    const facing = (dx * fx + dz * fz) / (d || 1);
    if (facing < 0.35) return;
    const score = d * (1.6 - facing);
    if (score < bestScore) { bestScore = score; best = t; }
  };
  MUSEUM.rooms[room].exhibits.forEach((ex, k) => {
    const [x, , z] = exhibitPosition(room, k);
    consider(x, z, 3.4, { type: "exhibit", id: ex.id, roomIndex: room, exhibit: { ...ex, roomIndex: room } });
  });
  if (room === ROOM_COUNT - 1 && game.ending) {
    const ex = ENDINGS[game.ending].exhibit;
    const [x, , z] = exhibitPosition(room, 0);
    consider(x, z, 3.4, { type: "exhibit", id: ex.id, roomIndex: room, exhibit: { ...ex, roomIndex: room } });
  }
  const pz = game.rooms[room].puzzle;
  if (room < ROOM_COUNT - 1) consider(3, roomCenterZ(room) + 8, 3.6, { type: "portal", id: `portal-${room}`, roomIndex: room, label: "Traverser le portail · vivre cette époque" });
  if (room < ROOM_COUNT - 1 && !game.rooms[room].restored) {
    const locked = pz && pz.status !== "solved";
    consider(0, roomCenterZ(room), 3.6, locked
      ? { type: "panel", id: `core-${room}`, roomIndex: room, label: "Examiner l'énigme du noyau" }
      : { type: "core", id: `core-${room}`, roomIndex: room, label: "Restaurer le noyau de mémoire" });
  }
  if (pz?.type === "decoder" && pz.status === "active") {
    const [tx, tz] = spotWorld(room, PUZZLE_SPOTS.terminal);
    consider(tx, tz, 3.2, { type: "panel", id: "terminal", roomIndex: room, label: "Écouter le terminal LIGO" });
    const [kx, kz] = spotWorld(room, PUZZLE_SPOTS.keypad);
    consider(kx, kz, 3.2, { type: "panel", id: "keypad", roomIndex: room, label: "Utiliser le clavier du décodeur" });
  }
  return best;
}
