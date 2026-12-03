// First-person player: keyboard (physical keys → works on AZERTY & QWERTY), mouse
// (pointer lock or drag), touch joystick, arrow keys for keyboard-only players.
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { LAYOUT, ROOM_COUNT, exhibitPosition, roomCenterZ, roomIndexAtZ } from "@shared/game.js";
import { MUSEUM, ENDINGS } from "@shared/museum.js";
import { input } from "../state/input.js";
import { useStore } from "../state/store.js";
import { buildColliders, resolve } from "./colliders.js";
import { dispatch, onEnterRoom, sendMove } from "../net/net.js";

const WALK = 4.2, RUN = 7, TURN = 2.2, SENS = 0.0022;

export default function Player() {
  const { camera, gl } = useThree();
  const pos = useRef({ x: 0, z: -3 });
  const yaw = useRef(0), pitch = useRef(0);
  const colliders = useRef({ key: "", list: [] });
  const roomRef = useRef(0);
  if (import.meta.env.DEV || location.search.includes("debug")) window.__a2046 = { pos: pos.current, yaw };

  // Keyboard + mouse wiring
  useEffect(() => {
    const el = gl.domElement;
    const uiOpen = () => uiBlocking(useStore.getState());
    const down = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (uiOpen()) return;
      input.keys.add(e.code);
      if (e.code === "KeyE" || e.code === "Enter") input.interact = true;
      if (e.code === "KeyH") useStore.setState((s) => ({ showHelp: !s.showHelp }));
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    };
    const up = (e) => input.keys.delete(e.code);
    const blur = () => input.keys.clear();

    let dragging = false;
    const mdown = (e) => {
      if (e.pointerType === "touch") return; // touch handled by HUD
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

    // Rebuild colliders only when doors change
    const key = state.game.doors.join();
    if (colliders.current.key !== key) colliders.current = { key, list: buildColliders(state.game.doors) };

    // Look
    yaw.current -= input.lookDX * SENS;
    pitch.current -= input.lookDY * SENS;
    input.lookDX = input.lookDY = 0;
    if (k.has("ArrowLeft")) yaw.current += TURN * dt;
    if (k.has("ArrowRight")) yaw.current -= TURN * dt;
    pitch.current = Math.max(-1.2, Math.min(1.2, pitch.current));

    // Move (KeyW/A/S/D are physical positions → Z/Q/S/D on AZERTY)
    let f = 0, s = 0;
    if (input.respawn) {
      input.respawn = false;
      pos.current.x = 0; pos.current.z = -3; yaw.current = 0; pitch.current = 0;
    }

    if (!uiBlocking(state)) {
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
    p.x += (-sin * f + cos * s) * speed; resolve(p, LAYOUT.playerR, colliders.current.list);
    p.z += (-cos * f - sin * s) * speed; resolve(p, LAYOUT.playerR, colliders.current.list);

    // Camera (+ tiny head-bob unless reduced motion)
    const bob = !state.settings.reducedMotion && len > 0.1 ? Math.sin(performance.now() / 110) * 0.03 : 0;
    camera.position.set(p.x, LAYOUT.eyeH + bob, p.z);
    camera.rotation.set(pitch.current, yaw.current, 0, "YXZ");

    // Room tracking
    const room = roomIndexAtZ(p.z);
    if (room !== roomRef.current) {
      roomRef.current = room;
      useStore.setState({ currentRoom: room });
      onEnterRoom(room);
    }

    // Find what the player is looking at / standing near
    const target = findTarget(p, yaw.current, room, state.game);
    const prev = state.nearTarget;
    if ((prev?.id ?? null) !== (target?.id ?? null)) useStore.setState({ nearTarget: target });

    if (input.interact) {
      input.interact = false;
      if (uiBlocking(state)) { /* a modal owns the keyboard */ }
      else if (target?.type === "exhibit") {
        document.exitPointerLock?.();
        useStore.setState({ plaque: target.exhibit });
      } else if (target?.type === "core") {
        dispatch({ type: "core:restore", roomIndex: target.roomIndex });
      }
    }

    sendMove(p.x, p.z, yaw.current, room);
  });

  return null;
}

// Any modal that should freeze movement and interaction
const uiBlocking = (s) => !!(s.plaque || s.game.pendingBeat || s.endingOpen);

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
    consider(x, z, 3.2, { type: "exhibit", id: ex.id, roomIndex: room, exhibit: { ...ex, roomIndex: room } });
  });
  if (room === ROOM_COUNT - 1 && game.ending) {
    const ex = ENDINGS[game.ending].exhibit;
    const [x, , z] = exhibitPosition(room, 0);
    consider(x, z, 3.2, { type: "exhibit", id: ex.id, roomIndex: room, exhibit: { ...ex, roomIndex: room } });
  }
  if (room < ROOM_COUNT - 1 && !game.rooms[room].restored) {
    consider(0, roomCenterZ(room), 3.4, { type: "core", id: `core-${room}`, roomIndex: room });
  }
  return best;
}
