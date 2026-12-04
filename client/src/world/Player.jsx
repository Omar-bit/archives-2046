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
import { Body, MUZZLE, animateBody } from "./Body.jsx";
import { openNpcChat } from "../ui/npcChatOpen.js";
import { puff, sparkBurst } from "./Particles.jsx";
import { combat } from "./combat.js";
import { sfx, setListener } from "../audio/sfx.js";
import { stepPhysics, setPhysicsColliders, rayBodies, impulse } from "./Physics.jsx";
import { award, discover } from "../game/progress.js";
import { ERA_REELS } from "../game/footage.js";
import { place } from "./place.js";
import { travelTo } from "./travel.js";
import { cine, camFx, playCinematic, endCinematic, sampleShot } from "./cinematic.js";
import { targets, beamFx, playerPos } from "./targets.js";
import { EXPEDITIONS, expeditionPoint } from "@shared/expeditions.js";
import { expeditionColliders, expeditionTarget } from "./Expedition.jsx";
import { interiorTarget, interiorColliders, interiorsRev } from "./Interiors.jsx";
import { drive, parkCar, stepDrive, driveTarget, drivableColliders, trafficBoxes } from "./Cars.jsx";

const WALK = 4.2, RUN = 7.2, TURN = 2.2, SENS = 0.0022;
const GRAVITY = 22, JUMP = 7.4;
export const SPAWN = [0, 16]; // the atrium, facing the galleries
const CAM_DIST = 4.4, SHOULDER = 0.85, HEAD = 2.05;
const FIRE_COOLDOWN = 0.28, RANGE = 32;
const ASSIST_MOUSE = THREE.MathUtils.degToRad(4), ASSIST_KEYS = THREE.MathUtils.degToRad(16);

// Player-frame hooks (puzzles that react to where the player stands)
export const frameHooks = new Set();

const dir = new THREE.Vector3(), right = new THREE.Vector3(), head = new THREE.Vector3();
const camTarget = new THREE.Vector3(), tmp = new THREE.Vector3(), muzzle = new THREE.Vector3();

export default function Player() {
  const { camera, gl, scene } = useThree();
  const pos = useRef({ x: SPAWN[0], z: SPAWN[1] });
  const motion = useRef({ y: 0, vy: 0, vx: 0, vz: 0, grounded: true, land: 0, recoil: 0 });
  const step = useRef(false), nearFade = useRef(false);
  const yaw = useRef(0), pitch = useRef(-0.12);
  const colliders = useRef({ key: "", list: [] });
  const roomRef = useRef(0);
  const avatar = useRef();
  const cooldown = useRef(0), lastAimKeys = useRef(false), walkT = useRef(0);
  const lastEra = useRef(undefined);
  const color = useStore((s) => s.players[s.myId]?.color || "#38bdf8");
  if (import.meta.env.DEV || location.search.includes("debug")) window.__a2046 = { pos: pos.current, yaw, pitch, avatar, scene, store: useStore, dispatch, drive, input, gl, camera };

  // Keyboard + mouse wiring
  useEffect(() => {
    const el = gl.domElement;
    const uiOpen = () => uiBlocking(useStore.getState());
    const down = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (uiOpen()) return;
      input.keys.add(e.code);
      if (e.code === "KeyE" || e.code === "Enter") input.interact = true;
      if (e.code === "KeyF") { input.fire = true; input.fireFromKeys = true; }
      if (e.code === "Space") input.jump = true;
      if (e.code === "KeyC") input.dodge = true;
      if (e.code === "KeyV" && !useStore.getState().cinematic) { document.exitPointerLock?.(); useStore.setState((s) => ({ showTravel: !s.showTravel })); }
      if (e.code === "KeyX") useStore.setState((s) => ({ settings: { ...s.settings, view: (s.settings.view ?? "first") === "first" ? "third" : "first" } }));
      if (e.code === "KeyM" && !useStore.getState().cinematic) { document.exitPointerLock?.(); travelTo("museum"); }
      if (e.code === "KeyJ" && !useStore.getState().encounter) useStore.setState((s) => ({ showJournal: !s.showJournal }));
      if (e.code === "KeyK") { document.exitPointerLock?.(); useStore.setState((s) => ({ showHowTo: !s.showHowTo })); }
      if (e.code === "KeyP" && !useStore.getState().cinematic) useStore.setState((s) => ({ photo: !s.photo }));
      if (e.code === "KeyH") useStore.setState((s) => ({ showHelp: !s.showHelp }));
      if (e.code === "KeyT" && useStore.getState().nearTarget?.chat) { e.preventDefault(); input.keys.delete("KeyT"); openNpcChat(useStore.getState().nearTarget.chat); }
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    };
    const up = (e) => input.keys.delete(e.code);
    const blur = () => input.keys.clear();

    let dragging = false;
    const mdown = (e) => {
      if (e.pointerType === "touch") return; // touch handled by HUD
      if (document.pointerLockElement === el && e.button === 0) { input.fire = true; input.fireHeld = true; input.fireFromKeys = false; return; }
      dragging = true;
      if (!document.pointerLockElement) el.requestPointerLock?.()?.catch?.(() => {});
    };
    const mup = () => { dragging = false; input.fireHeld = false; };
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
    const reduced = state.settings.reducedMotion;
    const p = pos.current, m = motion.current;

    if (input.respawn) {
      input.respawn = false;
      if (drive.active) parkCar();
      const at = input.respawnAt; input.respawnAt = null;
      p.x = at ? at[0] : SPAWN[0]; p.z = at ? at[1] : SPAWN[1]; m.y = 0; m.vy = 0; m.vx = m.vz = 0; yaw.current = input.respawnYaw ?? 0; input.respawnYaw = null; pitch.current = -0.12;
      if (!at) lastEra.current = undefined;
    }

    const where = state.escale || state.expedition;
    if (lastEra.current !== where) {
      const previous = lastEra.current;
      const first = previous === undefined;
      lastEra.current = where;
      if (!(first && where == null)) {
        const spawn = state.escale === "finale" ? [1500, 429] : state.escale === "timeline" ? [900, 466] : state.escale === "concert" ? [1200, 426] : state.escale === "moon" ? [600, 402] : previous === "moon" ? [8, 12] /* back by the Moon arch */ : state.escale === "berlin" ? [300, 438] : state.escale ? [0, 394] : previous === "tn" ? [-8, 12] /* back by the Tunisia arch */ : previous === "berlin" ? [-8, 18] /* back by the stadium arch */ : state.expedition == null ? [-3, roomCenterZ(previous ?? state.currentRoom) + 11] /* beside the portal */ : expeditionPoint(state.expedition, [0, 22]);
        p.x = spawn[0]; p.z = spawn[1];
      }
      m.y = 0; m.vy = 0;
      yaw.current = 0; pitch.current = -0.12;
      input.keys.clear(); input.joyX = input.joyY = 0;
      useStore.setState({ nearTarget: null, aimTarget: null });
    }

    // Rebuild colliders only when doors change
    const key = `${where}:${state.game.doors.join()}:${!!place.colliders}:${interiorsRev.v}:${drive.rev}`;
    if (colliders.current.key !== key) {
      colliders.current = { key, list: [...(state.escale ? (place.colliders || []) : state.expedition == null ? buildColliders(state.game.doors) : expeditionColliders(state.expedition)), ...interiorColliders(), ...drivableColliders()] };
      setPhysicsColliders(colliders.current.list);
    }
    const list = colliders.current.list;
    const playing = !cine.active;
    if (drive.active && cine.active) parkCar(); // a cinematic (portal, cutscene) takes the hero out of the car
    const driving = drive.active;
    const firstPerson = (state.settings.view ?? "first") === "first";

    // Look
    if (playing) {
      yaw.current -= input.lookDX * SENS;
      pitch.current -= input.lookDY * SENS;
    }
    input.lookDX = input.lookDY = 0;
    if (playing && !driving) {
      if (k.has("ArrowLeft")) yaw.current += TURN * dt;
      if (k.has("ArrowRight")) yaw.current -= TURN * dt;
      if (k.has("PageUp")) pitch.current += TURN * 0.5 * dt;
      if (k.has("PageDown")) pitch.current -= TURN * 0.5 * dt;
    }
    pitch.current = Math.max(-0.75, Math.min(0.85, pitch.current));

    // Move relative to the camera (KeyW/A/S/D are physical positions → Z/Q/S/D on AZERTY)
    let f = 0, s = 0;
    if (!blocked && playing && !driving) {
      if (k.has("KeyW") || k.has("ArrowUp")) f += 1;
      if (k.has("KeyS") || k.has("ArrowDown")) f -= 1;
      if (k.has("KeyA")) s -= 1;
      if (k.has("KeyD")) s += 1;
      f += -input.joyY; s += input.joyX;
    }
    const len = Math.hypot(f, s);
    if (len > 1) { f /= len; s /= len; }
    const running = k.has("ShiftLeft") || k.has("ShiftRight");
    const swimming = m.swim;
    const speed = swimming ? (running ? 5.2 : 3.4) : (running ? RUN : WALK) * (m.grounded ? 1 : 0.85);
    const sin = Math.sin(yaw.current), cos = Math.cos(yaw.current);
    // momentum: accelerate toward the wanted velocity (snappier on the ground than in the air)
    const wantX = (-sin * f + cos * s) * speed, wantZ = (-cos * f - sin * s) * speed;
    const accel = swimming ? 3 : m.grounded ? 14 : 4;
    m.vx += (wantX - m.vx) * Math.min(1, accel * dt);
    m.vz += (wantZ - m.vz) * Math.min(1, accel * dt);
    // knockback (drone hits, explosions)
    m.vx += camFx.kx || 0; m.vz += camFx.kz || 0; camFx.kx = camFx.kz = 0;

    // dodge roll (C): a short burst in the move direction (or forward); drone bolts miss during it
    m.dodgeCd = Math.max(0, (m.dodgeCd || 0) - dt);
    if (input.dodge) {
      input.dodge = false;
      if (m.grounded && !m.swim && !blocked && playing && !driving && m.dodgeCd === 0) {
        const mx = len > 0.1 ? (-sin * f + cos * s) : -sin, mz = len > 0.1 ? (-cos * f - sin * s) : -cos, ml = Math.hypot(mx, mz) || 1;
        m.dodge = 0.42; m.dodgeX = mx / ml; m.dodgeZ = mz / ml; m.dodgeCd = 0.75;
        combat.invulnUntil = performance.now() + 480;
        sfx("whoosh", { vol: 0.5, pitch: 1.3 }); puff(p.x, m.y, p.z, 8, { spread: 1.6 });
      }
    }
    if (m.dodge > 0) {
      m.dodge = Math.max(0, m.dodge - dt);
      const v = 4 + 9 * Math.sin((m.dodge / 0.42) * Math.PI);
      m.vx = m.dodgeX * v; m.vz = m.dodgeZ * v;
    }

    // only what is taller than our feet blocks us: we can jump onto desks and crates
    const blocking = list.filter((c) => c.h > m.y + 0.45);
    for (const b of trafficBoxes) if (b.h > m.y + 0.45) blocking.push(b); // cars driving by
    const ox = p.x, oz = p.z;
    p.x += m.vx * dt; resolve(p, LAYOUT.playerR, blocking);
    p.z += m.vz * dt; resolve(p, LAYOUT.playerR, blocking);
    if (dt > 0) { m.vx = (p.x - ox) / dt; m.vz = (p.z - oz) / dt; } // walls eat velocity

    // jump + gravity + landing on furniture
    // forgiving jumps: a short "coyote" window after leaving a ledge, and a jump pressed just
    // before landing still fires; releasing Space early makes a smaller hop
    m.coyote = m.grounded ? 0.12 : Math.max(0, (m.coyote || 0) - dt);
    m.buffer = Math.max(0, (m.buffer || 0) - dt);
    if (input.jump && driving) input.jump = false; // Space is the handbrake in a car
    if (input.jump) {
      input.jump = false;
      if (m.swim && !blocked && playing) { // swimming: a strong stroke forward
        m.vx += -sin * 4; m.vz += -cos * 4; sfx("whoosh", { vol: 0.35, pitch: 1.6 });
      } else m.buffer = 0.14;
    }
    if (m.buffer > 0 && (m.grounded || m.coyote > 0) && !m.swim && !blocked && playing) {
      m.vy = JUMP; m.grounded = false; m.coyote = 0; m.buffer = 0; m.jumpKey = k.has("Space");
      sfx("jump", { vol: 0.6 }); puff(p.x, m.y, p.z, 5, { spread: 0.9, size: 0.3 });
    }
    if (m.jumpKey && m.vy > 0 && !k.has("Space")) { m.vy *= 0.5; m.jumpKey = false; }
    if (m.vy <= 0) m.jumpKey = false;
    let ground = place.terrain && state.escale ? place.terrain(p.x, p.z) : 0;
    for (const c of list) {
      if (c.h > 3 || c.h > m.y + 0.45) continue;
      if (p.x > c.minX - 0.2 && p.x < c.maxX + 0.2 && p.z > c.minZ - 0.2 && p.z < c.maxZ + 0.2) ground = Math.max(ground, c.h);
    }
    // water: deep enough → swim at the surface (buoyancy), splash on entry
    const deep = place.water != null && state.escale && ground < place.water - 1.1;
    if (deep && m.y <= place.water - 0.95) {
      if (!m.swim) { m.swim = true; sfx("impact", { vol: Math.min(1, 0.3 + Math.abs(m.vy) * 0.08), pitch: 0.6 }); sfx("whoosh", { pitch: 0.5 }); if (m.vy < -7) { camFx.shake = 0.4; place.onDive?.(-m.vy); } }
      const float = place.water - 1.15;
      m.vy += (float - m.y) * 30 * dt; m.vy *= Math.max(0, 1 - 6 * dt);
      m.y += m.vy * dt;
      m.grounded = true;
    } else {
      if (m.swim && !deep) m.swim = false;
      if (m.swim && m.y > place.water - 0.5) m.swim = false;
    if (place.launch) { m.vy = place.launch; place.launch = 0; m.grounded = false; }
    m.vy -= GRAVITY * (place.gravity ?? 1) * (m.vy < 0 && place.drag ? place.drag : 1) * dt;
    m.y += m.vy * dt;
    if (m.y <= ground) {
      if (!m.grounded && m.vy < -3) {
        m.land = Math.min(1, -m.vy / 12);
        sfx("land", { force: Math.min(1, -m.vy / 11), vol: 0.8 });
        puff(p.x, ground, p.z, Math.round(4 + Math.min(10, -m.vy)), { spread: 1 + Math.min(2, -m.vy / 6), size: 0.4 });
        if (m.vy < -9) camFx.shake = Math.max(camFx.shake, 0.25);
      }
      m.y = ground; m.vy = 0; m.grounded = true;
    } else if (m.y > ground + 0.05) m.grounded = false;
    }
    m.land = Math.max(0, m.land - dt * 4);
    if (driving) {
      // at the wheel: the car moves, the hero sits in it; the camera swings in behind the car
      const go = !blocked && playing;
      const throttle = go ? THREE.MathUtils.clamp((k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) - input.joyY, -1, 1) : 0;
      const steer = go ? THREE.MathUtils.clamp((k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0) - (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - input.joyX, -1, 1) : 0;
      stepDrive(dt, { throttle, steer, handbrake: go && k.has("Space"), boost: k.has("ShiftLeft") || k.has("ShiftRight") }, blocking);
      p.x = drive.x; p.z = drive.z; m.y = 0; m.vy = 0; m.vx = m.vz = 0; m.grounded = true; m.swim = false;
      const back = drive.speed < -0.5 ? Math.PI : 0;
      yaw.current += Math.atan2(Math.sin(drive.yaw + back - yaw.current), Math.cos(drive.yaw + back - yaw.current)) * Math.min(1, dt * 2.6);
      pitch.current += (-0.2 - pitch.current) * Math.min(1, dt * 2);
    }
    playerPos.x = p.x; playerPos.z = p.z; playerPos.y = m.y; place.yaw = yaw.current;
    setListener(p.x, p.z);

    // Avatar animation: walk / run cycle, air pose, recoil, landing crouch
    const hspeed = Math.hypot(m.vx, m.vz);
    const move = Math.min(1, hspeed / WALK), run = Math.max(0, Math.min(1, (hspeed - WALK) / (RUN - WALK)));
    const prevPhase = walkT.current;
    if (m.grounded) walkT.current += dt * hspeed * 2.1;
    // footsteps on each foot plant
    if (m.grounded && hspeed > 0.8 && Math.floor(walkT.current / Math.PI) !== Math.floor(prevPhase / Math.PI)) {
      step.current = !step.current;
      sfx("step", { vol: 0.35 + run * 0.25, pitch: step.current ? 1 : 0.85, wet: 0.15 });
      if (run > 0.4 && !m.swim) puff(p.x - Math.cos(yaw.current) * (step.current ? 0.12 : -0.12), m.y, p.z + Math.sin(yaw.current) * (step.current ? 0.12 : -0.12), 2, { spread: 0.5, size: 0.22, up: 0.3, life: 0.6 });
    }
    m.recoil = Math.max(0, m.recoil - dt * 6);
    if (avatar.current) {
      avatar.current.position.set(p.x, m.y, p.z);
      avatar.current.rotation.y = yaw.current;
      const yawRate = (yaw.current - (m.lastYaw ?? yaw.current)) / Math.max(dt, 1e-4); m.lastYaw = yaw.current;
      m.lean = (m.lean || 0) + (THREE.MathUtils.clamp(yawRate * hspeed * 0.035, -0.28, 0.28) - (m.lean || 0)) * Math.min(1, dt * 8);
      animateBody(avatar.current, { t: performance.now() / 1000, phase: walkT.current, move, run, air: !m.grounded && !m.swim, vy: m.vy, recoil: m.recoil, land: m.land, reduced, swim: m.swim,
        lean: reduced ? 0 : m.lean, roll: m.dodge > 0 ? 1 - m.dodge / 0.42 : 0, aim: pitch.current });
    }

    // physics props: the player shoves them, they tumble and settle
    stepPhysics(dt, driving ? { x: p.x, y: 0, z: p.z, vx: -Math.sin(drive.yaw) * drive.speed, vz: -Math.cos(drive.yaw) * drive.speed, r: 1.4 }
      : { x: p.x, y: m.y, z: p.z, vx: m.vx, vz: m.vz, r: 0.45 });

    // Camera: a cinematic owns it, otherwise over-the-shoulder, pulled in when a wall is behind
    dir.set(-sin * Math.cos(pitch.current), Math.sin(pitch.current), -cos * Math.cos(pitch.current));
    right.set(cos, 0, -sin);
    head.set(p.x, HEAD + m.y - m.land * 0.15, p.z);
    if (cine.active) {
      const a = cine.active;
      if (!a.begun) { // start the clock on the first rendered frame (the 3D may still have been loading)
        a.begun = true; a.start = performance.now();
        const c = useStore.getState().cinematic;
        if (c) useStore.setState({ cinematic: { ...c, start: a.start } });
      }
      a.t = (performance.now() - a.start) / 1000; // wall clock: never stalls with the frame rate
      for (const c of a.cues) if (!c.done && a.t >= c.at) { c.done = true; c.fn(); }
      const shot = sampleShot(a.shots, Math.min(a.t, a.dur));
      camera.position.copy(shot.pos);
      camera.lookAt(shot.look);
      if (Math.abs(camera.fov - shot.fov) > 0.01) { camera.fov = shot.fov; camera.updateProjectionMatrix(); }
      if (a.t >= a.dur) endCinematic();
    } else if (state.npcChat?.focus) {
      // conversation: close-up on the character's face, filmed over the hero's shoulder
      const [fx, fy, fz] = state.npcChat.focus;
      let vx = p.x - fx, vz = p.z - fz; const d = Math.hypot(vx, vz) || 1; vx /= d; vz /= d;
      yaw.current = Math.atan2(vx, vz); // the hero turns to face the character
      tmp.set(fx + vx * 1.45 - vz * 0.42, fy + 0.02, fz + vz * 1.45 + vx * 0.42);
      camera.position.lerp(tmp, camera.position.distanceTo(tmp) > 6 ? 1 : Math.min(1, dt * 4));
      camTarget.set(fx + vz * 0.12, fy - 0.2, fz - vx * 0.12); // face in the upper third, above the subtitles
      camera.lookAt(camTarget);
      if (Math.abs(camera.fov - 42) > 0.05) { camera.fov += (42 - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
    } else if (firstPerson) {
      // first-person: the eyes of the hero (or the driver's seat), no body in the way
      if (driving) camera.position.set(p.x - cos * 0.4 + sin * 0.2, 1.2, p.z + sin * 0.4 + cos * 0.2);
      else camera.position.set(p.x - sin * 0.15, 1.68 + m.y - m.land * 0.15 + (m.dodge > 0 ? -0.6 : 0), p.z - cos * 0.15);
      camTarget.copy(camera.position).addScaledVector(dir, 10);
      camera.lookAt(camTarget);
      const fov = 75 + run * 5 + (driving ? Math.min(12, Math.abs(drive.speed) * 0.6) : 0) + camFx.fovKick;
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix(); }
    } else {
      if (driving) head.y += 0.6;
      tmp.copy(dir).multiplyScalar(driving ? -7.5 : -CAM_DIST).addScaledVector(right, driving ? 0 : SHOULDER);
      const want = tmp.length();
      tmp.normalize();
      const clear = Math.max(0.35, segmentClear(head.x, head.y, head.z, tmp.x, tmp.y, tmp.z, want, list, 0.15) - 0.2);
      camera.position.copy(head).addScaledVector(tmp, Math.min(want, clear));
      const ceil = place.ceil ?? (state.escale ? 30 : state.expedition == null ? (p.z > 0 ? 11 : LAYOUT.roomH) - 0.25 : 20);
      camera.position.y = Math.max(0.35, Math.min(ceil, camera.position.y));
      camTarget.copy(head).addScaledVector(dir, 12).addScaledVector(right, driving ? 0 : SHOULDER * 0.6);
      camera.lookAt(camTarget);
      // speed adds a touch of FOV, shots kick it
      const fov = 70 + run * 6 + (driving ? Math.min(12, Math.abs(drive.speed) * 0.6) : 0) + camFx.fovKick + (m.dodge > 0 && !reduced ? Math.sin((m.dodge / 0.42) * Math.PI) * 7 : 0);
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix(); }
    }
    camFx.fovKick = Math.max(0, camFx.fovKick - dt * 20);
    if (camFx.shake > 0 && !reduced) {
      const sh = camFx.shake * 0.12;
      camera.position.x += (Math.random() - 0.5) * sh; camera.position.y += (Math.random() - 0.5) * sh;
      camera.rotation.z += (Math.random() - 0.5) * sh * 0.3;
    }
    camFx.shake = Math.max(0, camFx.shake - dt * 1.8);
    if (avatar.current) avatar.current.visible = !state.npcChat && !driving && !firstPerson; // the close-up films the character, not our back
    if (avatar.current) {
      // fade the avatar when the camera is squeezed against it
      const near = !cine.active && camera.position.distanceTo(head) < 1.1;
      if (near !== nearFade.current) {
        nearFade.current = near;
        avatar.current.traverse((o) => { if (o.material) o.material.opacity = near ? 0.25 : 1; });
      }
    }

    // Room tracking
    const room = state.escale ? 0 : state.expedition ?? roomIndexAtZ(p.z);
    if (room !== roomRef.current) {
      roomRef.current = room;
      useStore.setState({ currentRoom: room });
      onEnterRoom(room);
    }
    for (const hook of frameHooks) hook(p, room, state);
    if (state.expedition == null && !state.escale) localTick(p.x, p.z, room);

    // What the beam would hit (crosshair ray from the camera, with aim assist)
    camera.getWorldDirection(tmp);
    muzzle.copy(MUZZLE).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw.current).add(tmp.set(p.x, m.y, p.z));
    camera.getWorldDirection(tmp);
    const aim = playing ? findAimTarget(camera.position, tmp, muzzle, list, lastAimKeys.current ? ASSIST_KEYS : ASSIST_MOUSE) : null;
    if ((state.aimTarget?.id ?? null) !== (aim?.id ?? null)) {
      useStore.setState({ aimTarget: aim ? { id: aim.id, label: aim.t.label } : null });
    }

    // Fire the chrono-beam
    cooldown.current = Math.max(0, cooldown.current - dt);
    if (input.fireHeld && cooldown.current === 0 && document.pointerLockElement) input.fire = true;
    if (input.fire) {
      const fromKeys = input.fireFromKeys;
      input.fire = false;
      lastAimKeys.current = fromKeys;
      if (!blocked && playing && !driving && cooldown.current === 0) {
        cooldown.current = FIRE_COOLDOWN;
        m.recoil = 1; camFx.fovKick = 2.5;
        sfx("fire", { vol: 0.7, wet: 0.2 });
        // keyboard/touch fire uses the wider assist cone
        const shot = fromKeys ? findAimTarget(camera.position, tmp, muzzle, list, ASSIST_KEYS) : aim;
        const wall = segmentClear(camera.position.x, camera.position.y, camera.position.z, tmp.x, tmp.y, tmp.z, RANGE, list, 0.3);
        const prop = rayBodies(camera.position, tmp, wall);
        const shotDist = shot ? camera.position.distanceTo(shot.t.pos) : Infinity;
        beamFx.from = muzzle.toArray();
        if (prop && prop.dist < shotDist) {
          // physics prop in the way: the beam shoves it
          const b = prop.body;
          beamFx.to = [b.x, b.y, b.z];
          beamFx.hit = true;
          impulse(b, tmp.x * 7, 3 + tmp.y * 4, tmp.z * 7, 9);
          sfx("thud", { x: b.x, z: b.z, force: 0.9 });
          if (b.scoredAt == null || b.age - b.scoredAt > 6) { b.scoredAt = b.age; award(10, "Impact"); }
        } else if (shot) {
          beamFx.to = shot.t.pos.toArray();
          beamFx.hit = true;
          sparkBurst(shot.t.pos.x, shot.t.pos.y, shot.t.pos.z, 10, 5);
          shot.t.hit();
          award(40, "Tir");
          sfx("hit", { x: shot.t.pos.x, z: shot.t.pos.z, vol: 0.8 });
        } else {
          beamFx.to = camera.position.clone().addScaledVector(tmp, wall).toArray();
          beamFx.hit = false;
        }
        beamFx.age = 0; beamFx.active = true;
      }
    }

    // Find what the player stands near / faces (E to interact)
    const target = !playing ? null : driveTarget(p) || interiorTarget(p) || place.targets?.(p, yaw.current) || (state.escale ? null
      : state.expedition == null ? (atriumTarget(p) || findTarget(p, yaw.current, room, state.game)) : expeditionTarget(p, state.expedition, yaw.current));
    const prev = state.nearTarget;
    const tk = (t) => (t ? `${t.type}:${t.id}` : null);
    if (tk(prev) !== tk(target)) useStore.setState({ nearTarget: target });

    if (input.interact) {
      input.interact = false;
      if (blocked || !playing) { /* a modal or a cinematic owns the keyboard */ }
      else if (target?.act) { target.act(); }
      else if (target?.type === "encounter") {
        document.exitPointerLock?.();
        sfx("click");
        useStore.setState({ encounter: { era: target.era, npc: target.npc, taskId: target.taskId } });
      } else if (target?.type === "portal") {
        const era = target.roomIndex;
        const look = new THREE.Vector3(3, 1.7, roomCenterZ(era) + 8);
        playCinematic("portal", { era, from: camera.position.clone(), look }, () => {
          useStore.setState({ expedition: era });
          playCinematic("arrival", { era }, () => {
            const st = useStore.getState(), seen = st.career.reels || [];
            // first visit: the real archive footage of the era, then the mission
            if (!seen.includes(era)) {
              const career = { ...st.career, reels: [...seen, era] };
              useStore.setState({ career });
              try { localStorage.setItem("a2046:career:v1", JSON.stringify(career)); } catch { /* private mode */ }
              import("../ui/Footage.jsx").then((m) => m.playReel(ERA_REELS[era].title, ERA_REELS[era].shots));
            }
            st.say(EXPEDITIONS[era].intro, "Votre mission");
          });
        });
      } else if (target?.type === "discovery") {
        document.exitPointerLock?.();
        discover(target.era, target.discovery);
      } else if (target?.type === "return") {
        sfx("portal");
        useStore.setState({ expedition: null });
      } else if (target?.type === "exhibit") {
        document.exitPointerLock?.();
        sfx("click");
        useStore.setState({ plaque: target.exhibit });
      } else if (target?.type === "core") {
        dispatch({ type: "core:restore", roomIndex: target.roomIndex });
      } else if (target?.type === "panel") {
        document.exitPointerLock?.();
        sfx("click");
        useStore.setState({ puzzlePanel: { room: target.roomIndex, at: target.id.startsWith("core") ? "core" : target.id } });
      }
    }

    sendMove(p.x, p.z, yaw.current, room);
  });

  return <Body ref={avatar} color={color} />;
}

// Any modal that should freeze movement and interaction
export const uiBlocking = (s) => !!(s.cinematic || s.reel || s.discovery || s.showJournal || s.encounter || s.plaque || s.game.pendingBeat || s.endingOpen || s.puzzlePanel != null || s.tnFact || s.showTravel || s.showHowTo || s.npcChat || s.letter || s.credits || (s.howToAuto !== false && !localStorage.getItem("a2046:howto:v1")));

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

// The stopover arches in the atrium: Tunisian seaside and the 2006 World Cup final
export const STOPOVERS = [
  { id: "tn", x: -12.5, z: 12, label: "Escale en Tunisie : Sidi Bou Saïd", card: ["ESCALE", "Sidi Bou Saïd, Tunisie"], cine: "tunisia" },
  { id: "moon", x: 12.5, z: 12, label: "Escale : Apollo 11, les premiers pas sur la Lune", card: ["20 JUILLET 1969", "Mer de la Tranquillité, Lune"], cine: "moon" },
  { id: "berlin", x: -12.5, z: 20, label: "Escale : la finale de la Coupe du monde 2006", card: ["9 JUILLET 2006", "Berlin, Olympiastadion"], cine: "berlin" }
];
function atriumTarget(p) {
  if (p.z < 0) return null;
  const s = STOPOVERS.find((o) => Math.hypot(p.x - o.x, p.z - o.z) < 3);
  return s ? { type: "escale", id: `escale-${s.id}`, label: s.label, act: () => {
    document.exitPointerLock?.();
    playCinematic("portal", { era: 0, from: new THREE.Vector3(s.x + (s.x < 0 ? 4.5 : -4.5), 2.3, s.z), look: new THREE.Vector3(s.x, 1.7, s.z), card: s.card }, () => {
      useStore.setState({ escale: s.id });
      playCinematic(s.cine, {});
    });
  } } : null;
}
