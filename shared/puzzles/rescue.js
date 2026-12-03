// Puzzle 4 — Rescue run (room 3, after the collapse). Six memory shards, each guarded by an
// ORACLE drone. Shoot the drone, then walk over the shard. A 90 s countdown starts when the
// first player enters. Solved at 4 shards; if time runs out it is solved anyway, but chaos += 1.
// Nobody hard-fails. A paired phone can "shake to recharge": +10 s, at most 3 times.
export const SHARD_COUNT = 6;
export const RESCUE_MS = 90_000;
const NEEDED = 4;

export const rescue = {
  type: "rescue",

  init() {
    return {
      deadline: null,
      drones: Array(SHARD_COUNT).fill(true),
      collected: Array(SHARD_COUNT).fill(false),
      extensions: 0,
      timedOut: false
    };
  },

  apply(data, action, playerId, ctx, puzzle) {
    const finished = puzzle.status === "solved";
    switch (action.action) {
      case "start":
        if (data.deadline || finished) return { ok: true, quiet: true };
        data.deadline = ctx.now + RESCUE_MS;
        return { ok: true, events: [{ type: "puzzle:update", roomIndex: 3, result: "start", deadline: data.deadline }] };

      case "droneHit": {
        const i = action.payload?.drone;
        if (!Number.isInteger(i) || i < 0 || i >= SHARD_COUNT) return { ok: false, error: "Drone inconnu." };
        if (!data.drones[i]) return { ok: true, quiet: true };
        data.drones[i] = false;
        if (!data.deadline && !finished) data.deadline = ctx.now + RESCUE_MS;
        return { ok: true, events: [{ type: "puzzle:update", roomIndex: 3, result: "drone", drone: i, by: playerId }] };
      }

      case "collect": {
        if (!ctx.trusted) return { ok: false, error: "Marchez sur l'éclat pour le récupérer." };
        const i = action.payload?.shard;
        if (!Number.isInteger(i) || i < 0 || i >= SHARD_COUNT) return { ok: false, error: "Éclat inconnu." };
        if (data.collected[i]) return { ok: true, quiet: true };
        if (data.drones[i]) return { ok: false, error: "Un drone d'ORACLE protège cet éclat : abattez-le d'abord." };
        data.collected[i] = true;
        const n = data.collected.filter(Boolean).length;
        return { ok: true, rescued: n, solved: !finished && n >= NEEDED, events: [{ type: "puzzle:update", roomIndex: 3, result: "shard", shard: i, count: n, by: playerId }] };
      }

      case "expire":
        if (finished || !data.deadline || ctx.now < data.deadline) return { ok: true, quiet: true };
        data.timedOut = true;
        return { ok: true, solved: true, chaos: 1, events: [{ type: "puzzle:update", roomIndex: 3, result: "timeout" }] };

      case "extend":
        if (!ctx.trusted) return { ok: false, error: "Secouez le chrono-dispositif pour recharger." };
        if (finished || !data.deadline || data.extensions >= 3) return { ok: true, quiet: true };
        data.extensions++;
        data.deadline += 10_000;
        return { ok: true, events: [{ type: "puzzle:update", roomIndex: 3, result: "extend", deadline: data.deadline, left: 3 - data.extensions }] };

      default:
        return { ok: false, error: "Action inconnue." };
    }
  }
};
