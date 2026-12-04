// Mutable input state shared by keyboard, mouse, touch joystick and the Player.
// Kept outside React/zustand on purpose: it changes every frame.
export const input = {
  keys: new Set(),
  lookDX: 0,      // accumulated look deltas (px), consumed each frame
  lookDY: 0,
  joyX: 0,        // virtual joystick (-1..1)
  joyY: 0,
  interact: false, // one-shot
  fire: false,     // one-shot: chrono-beam
  fireFromKeys: false,
  jump: false,
  dodge: false,     // one-shot: dodge roll (C)     // one-shot // keyboard/touch fire → wider aim assist
  fireHeld: false, // mouse button held: automatic fire
  respawnAt: null,
  respawnYaw: null, // optional facing for the next respawn (leaving a house) // optional [x, z] for the next respawn (shield broken)
  respawn: false   // one-shot: back to the entrance (game restart)
};

// Remote players' transforms (written by the network layer, read in useFrame)
export const remoteTransforms = new Map(); // id -> { x, z, yaw, room }
