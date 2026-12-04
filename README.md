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

Tests: `node server/test/solo.mjs` (whole story + every puzzle through the shared reducer), `node server/test/ai.mjs` (AI gateway, no network) and, with a server running, `node server/test/mp.mjs http://localhost:3001` (two clients solve the co-op puzzles, pair a phone, post on the wall and play the whole story; run it with `WALL_FILE` pointing to a scratch file if you don't want its test message on your wall).

Single-deploy mode: `npm run build && npm start` → the server serves the built client on port 3001.
Split deploy (Vercel + Render): set `VITE_SERVER_URL` in the client (see `client/.env.example`).

## Structure

```
shared/
  museum.js     ← ALL content (rooms, exhibits, dialogue, BEATS choices, ENDINGS). Edit here only.
  game.js       ← layout + game rules (reducer, votes, endings, puzzle routing). Runs on server AND in solo mode.
  puzzles/      ← one module per room puzzle: init / refresh / apply / view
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

## Co-op puzzles

Each memory core is locked until its room's puzzle is solved (`rooms[i].puzzle.status`: locked → active → solved). Every puzzle works in solo and gets harder to do alone online, so players have to talk. All of them can be read and played from an accessible panel (E on the core).

| Room | Puzzle | Solo | Co-op |
|---|---|---|---|
| 2006–2015 | **Timeline**: revive the 5 memories with the beam, oldest first. A wrong one flashes red. | all cards | cards are dealt between players; only the holder can revive one |
| 2015–2026 | **Decoder**: the LIGO terminal shows three successive channels of 4 symbols; type them on the keypad at the other end (shoot the keys). | walk and remember | only the "listener" sees the signal, only the others can type |
| 2026–2033 | **Sync plates**: all plates active at once (a plate stays on 12 s solo, 4 s online). | 2 plates, run | one plate per player (max 3) |
| 2033–2040 | **Rescue**: 90 s countdown, shoot ORACLE's drones and walk over 4 of the 6 freed shards. | same | split roles |

- The rescue never hard-fails: when time runs out the core still unlocks, but chaos +1 (it can change the ending).
- Floor puzzles are checked by the authority from positions (`positionActions`): the server on `player:move`, the client itself in solo. Clients can't claim a step or a pickup.
- The decoder sequence is hidden per player (`viewGame`), so online clients never receive it unless they are the listener.
- Joins and leaves re-deal the timeline cards, resize the plates and hand the terminal to someone else (`refreshPuzzles`).

## Phone chrono-device (optional)

Online, the "Téléphone" button in the HUD shows a QR code for `/device?room=CODE&pid=ID`. The phone binds to that player's seat (`device:join`, checked on the server).

- "Activer le chrono-dispositif" asks for motion permission (`DeviceMotionEvent.requestPermission` on iOS). A shake (over 24 m/s², 1 s debounce, also enforced on the server) sends `device:sensor`, which adds 10 s to the rescue countdown, at most 3 times. A button does the same for phones without sensors.
- The server pushes `device:state` (phase, rescue timer, shards) and `device:command`: vibration and a red flash during the collapse, pulses when a puzzle is solved.
- The decoder signal is shown on the listener's phone only.
- Nothing requires a phone: every puzzle is solvable without one. Phones must reach the server, so open the game via the computer's LAN IP (not `localhost`) when testing.

## 2046 message wall

Teams that reach 2046 can leave a message for the next visitors ("Laisser un message" in the *Votre 2046* panel). The last 12 appear on the hall's right wall; the accessible visit lists them all.

- Storage: `server/data/wall.json` (last 200, atomic writes, survives restarts; path overridable with `WALL_FILE`). It sits behind a `list` / `add` repository (`server/src/wall.js`), so a database can replace it without touching the routes.
- Moderation (`shared/moderation.js`, also run client-side for instant feedback): 3–140 characters, no links, a French/English word list with accent and l33t normalisation. Names are filtered too.
- Online: `wall:submit` over the socket, only once the game is in `ENDING`, one message per player per game; everyone receives `wall:new`. Solo: `POST /api/wall` (rate-limited per IP), and with no server the message stays in `localStorage`.
- `GET /api/wall?limit=40` returns the newest first.

## AI guide

The guide's lines are written by an LLM from the game state (phase, room, recent choices, scores, player names, and the room's plaques as the only allowed facts). The AI can't block the game: every call has a timeout and falls back to scripted lines (`shared/guide.js`).

- Config in `server/.env` (see `server/.env.example`): `AI_PROVIDER` = `anthropic` | `openai` | `gemini` | `groq` | `none`, `AI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS` (default 4000). The key never leaves the server.
- When it speaks: first entry in a room (adds flavour after the curated intro), after each choice, the 2033 collapse (after the scripted "ALERTE" line), and the 2046 epilogue.
- Falls back to the script when the provider is `none` or has no key, on timeout, on invalid JSON, or after more than 10 calls per minute for one room.
- Online: `guide:request` over the socket, with one AI call per moment shared by the whole room. Solo: `POST /api/guide` if a server is reachable, otherwise the local script.
- AI lines carry an "IA" badge in the captions. `mood` (warm/uneasy/cold/hostile) sets the guide orb's colour and pulse and the caption border.
- `GET /api/health` shows which provider is active.

Credits: fonts Orbitron & Inter (SIL OFL) via Fontsource. All 3D artifacts are procedural.

## Extended expedition

Restoring rooms 1–3 now requires reviving three exhibits as well as solving the puzzle. The HUD tracks the next objective. The decoder has three saved stages; a wrong symbol resets only the current channel. Solo pressure plates allow 12 seconds, including when a teammate disconnects.

To win the Alliance ending: complete all four cores and choose Open / Human / Refuse / Rewrite (trust 4, chaos 0). Rescue timeout still allows completion with one chaos point. The help panel explains the victory thresholds and the ending panel explicitly marks Alliance as a victory.

The museum uses local procedural architecture (beams, paneling, ceiling fixtures, service pipes and wayfinding); no external map download is required.

## Playable historical expeditions

Start a new game to arrive directly in the 2012 research campus. Each museum era now opens a separate, walkable 80 × 80 metre location through its portal:

- 2012: research campus, cryogenic tuning, beam synchronization, evidence review.
- 2015: night observatory, noise isolation, signal comparison, open publication.
- 2030 (fiction): solar district, battery balancing, grid sequencing, clinic power.
- 2034 (fiction): blackout refuge, radio tuning, archive backups, seed distribution.

Eight fictional witnesses have authored personalities, personal questions, mission dialogue, and era-specific clothing. Walk near an NPC or console and press **E**. Complete the three operations and report back to the mission contact; the diamond marks the current objective. Errors can always be retried. Completed stages are shared online; interactions are checked against server-held player positions. The existing movement protocol remains client-reported and is not an anti-cheat system.

Finish the field mission before restoring its museum core. The journal and HUD track both. The normal Alliance choices still win after all four expeditions. Solo actions save a local checkpoint; **Reprendre mon expédition** restores it after a reload. Multiplayer remains session-based. Sound is opt-in; voice playback uses the browser's available French speech voice, with subtitles always present.

### Open-source engine and assets

Rendering uses Three.js, React Three Fiber, Drei and the existing postprocessing stack. Six bundled CC0 GLB assets by Quaternius provide four character outfits, buildings and trees. Characters use skeletal poses, breathing/gesture motion and proximity facing; these are not motion-captured performances. Environment models are local, with fallback meshes if an asset cannot load. Details, machinery, mission lighting and landmarks are authored in Three.js.

See `client/public/models/manifest.json` for source URLs and file hashes, and `UPSTREAM-LICENSES.md` for the upstream attribution record. Original packs: [Modular Men](https://quaternius.com/packs/ultimatemodularcharacters.html), [Modular Women](https://quaternius.com/packs/ultimatemodularwomen.html), [Buildings](https://quaternius.com/packs/buildings.html), [Nature](https://quaternius.com/packs/ultimatenature.html). GLB conversions: [quaternius-showcase](https://github.com/trebeljahr/quaternius-showcase).

This is a stylized browser adventure foundation, not a photorealistic console production. The field operations are simplified educational reconstructions rather than scientific instrument simulations.

## Service IA des PNJ (`ai-service/`)

Le service qui fait parler les personnages (FastAPI, Groq ou modèle local) vit dans `ai-service/`, importé avec son historique depuis `museum-ai-service`. Le serveur du jeu l'appelle via `AI_SERVICE_URL` (par défaut `http://127.0.0.1:8000`) ; sans lui, les PNJ répondent avec leurs répliques écrites à l'avance.

```bash
cd ai-service
cp .env.example .env   # puis renseigner la clé du fournisseur
python -m venv .venv && .venv/Scripts/pip install -e ".[api]"
.venv/Scripts/python -m uvicorn museum_llm.api:app --host 127.0.0.1 --port 8000
```
