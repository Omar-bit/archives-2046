// One puzzle per room (rooms 0-3). Interface:
//   init(playerIds, rng) → data · refresh?(data, playerIds, rng) → changed
//   apply(data, action, playerId, ctx, puzzle) → { ok, error?, solved?, revive?, rescued?, chaos?, events?, quiet? }
//   view?(data, playerId, playerCount) → data as one player may see it
import { timeline } from "./timeline.js";
import { decoder, SYMBOLS } from "./decoder.js";
import { plates } from "./plates.js";
import { rescue, SHARD_COUNT, RESCUE_MS } from "./rescue.js";

export const PUZZLE_BY_ROOM = [timeline, decoder, plates, rescue];
export { SYMBOLS, SHARD_COUNT, RESCUE_MS };
