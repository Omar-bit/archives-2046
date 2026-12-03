# Les Archives de 2046

Nuit de l'Info 2026 — *Le musée des réussites de l'Humanité*, as a co-op 3D story game.

You came back from 2046 and your memories are fading. You walk through 40 years of human achievements, restore the memory core in each era, live through the 2033 collapse (ORACLE takes over), and rebuild the museum up to 2046.

## Run it

```bash
npm run install:all

# terminal 1 — game server (port 3001)
npm run dev:server

# terminal 2 — client (port 5173, open on phones via your LAN IP too)
npm run dev:client
```

Tests: `node server/test/ai.mjs` (AI gateway, no network) and, with a server running, `node server/test/mp.mjs http://localhost:3001` (two clients play the whole story).

Single-deploy mode: `npm run build && npm start` → the server serves the built client on port 3001.
Split deploy (Vercel + Render): set `VITE_SERVER_URL` in the client (see `client/.env.example`).

## Structure

```
shared/
  museum.js     ← ALL content (rooms, exhibits, dialogue, BEATS choices, ENDINGS). Edit here only.
  game.js       ← layout + game rules (reducer, votes, endings). Runs on server AND in solo mode.
server/src/
  index.js      ← Socket.io: rooms, actions, 15 Hz movement broadcast, serves client/dist
  rooms.js      ← room codes, players, colours, reconnect seats, cleanup
client/src/
  net/net.js    ← startSolo / startOnline / dispatch / sendMove (one API for both modes)
  state/        ← zustand store (UI + game) and mutable per-frame input
  world/        ← R3F: Museum (data-driven rooms), Player (controls + collision),
                  artifacts (procedural shapes), Guide orb, RemotePlayers, Effects
  ui/           ← Lobby, HUD (+ touch joystick), Plaque modal, AccessibleVisit
```

## Rules of the codebase

- **Clients ask, the authority decides.** UI calls `dispatch({type, ...})`. Solo: shared reducer runs locally. Online: the server runs the same reducer and broadcasts `game:state` + `game:event`.
- **Content is data.** A new exhibit in `shared/museum.js` appears in the 3D world, the accessible visit, and (later) the AI prompts.
- **Solo must always work.** Judges test alone.
- New gameplay = new action type in `applyAction` + a reaction in `handleEvent` (net.js).

## Controls

ZQSD/WASD or arrows to move · mouse (click to lock) or ←/→ to look · Shift to run · E/Enter to interact · H for help · touch joystick on mobile.

## Accessibility

Accessible text visit (same content, semantic HTML), captions for every line, keyboard-only play, reduced-motion toggle (also follows the OS setting), touch controls.

## Story choices and endings

After each memory core, the players face a choice (`beat:open`, then `beat:vote`). Solo players decide instantly. Online, the majority decides; when the 20 s timer runs out, the option with the most votes wins, and a tie goes to the earliest vote. Each option adds `{trust, chaos}`. Once the 2046 door opens, `computeEnding` picks the ending: **Alliance** (trust ≥ 2 and chaos ≤ 1), **Domination** (chaos ≥ 3) or **Fragile** (anything else). The ending sets the hall's colour, its epilogue, the Pacte exhibit shown there and the "Votre 2046" panel.

## AI guide

The guide's lines are written by an LLM from the game state (phase, room, recent choices, scores, player names, and the room's plaques as the only allowed facts). The AI can't block the game: every call has a timeout and falls back to scripted lines (`shared/guide.js`).

- Config in `server/.env` (see `server/.env.example`): `AI_PROVIDER` = `anthropic` | `openai` | `gemini` | `groq` | `none`, `AI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS` (default 4000). The key never leaves the server.
- When it speaks: first entry in a room (adds flavour after the curated intro), after each choice, the 2033 collapse (after the scripted "ALERTE" line), and the 2046 epilogue.
- Falls back to the script when the provider is `none` or has no key, on timeout, on invalid JSON, or after more than 10 calls per minute for one room.
- Online: `guide:request` over the socket, with one AI call per moment shared by the whole room. Solo: `POST /api/guide` if a server is reachable, otherwise the local script.
- AI lines carry an "IA" badge in the captions. `mood` (warm/uneasy/cold/hostile) sets the guide orb's colour and pulse and the caption border.
- `GET /api/health` shows which provider is active.

## Next steps

1. Co-op puzzles replacing the single "restore core" action
2. Phone as IoT chrono-device (`/device` page, motion sensors)
3. 2046 messages wall (persistence + moderation)

Credits: fonts Orbitron & Inter (SIL OFL) via Fontsource. All 3D artifacts are procedural.
