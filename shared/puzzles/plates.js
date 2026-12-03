// Puzzle 3 — Sync plates (room 2). n floor plates must all be active at the same time.
// A plate stays active for 4 s after someone stands on it (12 s in solo).
// n = min(players, 3) online; solo gets 2 plates (one plate alone would not be a puzzle).
// Positions come from player movement, checked by the authority (server, or the solo client).
export const plates = {
  type: "plates",

  init(playerIds) {
    const players = playerIds.length;
    const n = players > 1 ? Math.min(players, 3) : 2;
    return { n, windowMs: players > 1 ? 4000 : 12000, activeUntil: Array(n).fill(0) };
  },

  refresh(data, playerIds) {
    const n = playerIds.length > 1 ? Math.min(playerIds.length, 3) : 2;
    const windowMs = playerIds.length > 1 ? 4000 : 12000;
    if (n === data.n && data.windowMs === windowMs) return false;
    data.n = n;
    data.windowMs = windowMs;
    data.activeUntil = Array(n).fill(0);
    return true;
  },

  apply(data, action, playerId, ctx) {
    if (action.action !== "step") return { ok: false, error: "Action inconnue." };
    if (!ctx.trusted) return { ok: false, error: "Les plaques détectent votre présence, marchez dessus." };
    const i = action.payload?.plate;
    if (!Number.isInteger(i) || i < 0 || i >= data.n) return { ok: false, error: "Plaque inconnue." };
    const wasActive = data.activeUntil[i] > ctx.now;
    data.activeUntil[i] = ctx.now + data.windowMs;
    const solved = data.activeUntil.every((t) => t > ctx.now);
    const events = wasActive ? [] : [{ type: "puzzle:update", roomIndex: 2, result: "plate", plate: i, by: playerId }];
    return { ok: true, solved, events, quiet: wasActive && !solved };
  }
};
