// The 2046 message wall. Storage sits behind a tiny repository interface
// (list / add) so the JSON file can be swapped for a database without touching the routes.
import { readFile, writeFile, rename, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";

export const WALL_CAP = 200;

export function createJsonWallRepo(file) {
  let cache = null;
  let writing = Promise.resolve();

  async function load() {
    if (cache) return cache;
    try {
      const data = JSON.parse(await readFile(file, "utf8"));
      cache = Array.isArray(data) ? data : [];
    } catch { cache = []; }
    return cache;
  }

  // Atomic write (tmp + rename), serialised so concurrent posts never interleave
  function persist() {
    const snapshot = JSON.stringify(cache, null, 1);
    writing = writing.then(async () => {
      await mkdir(dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await writeFile(tmp, snapshot);
      await rename(tmp, file);
    }).catch((e) => console.error("wall: write failed", e.message));
    return writing;
  }

  return {
    async list(limit = 40) {
      const all = await load();
      return all.slice(-Math.max(1, Math.min(limit, WALL_CAP))).reverse(); // newest first
    },
    async add({ name, text, ending }) {
      const all = await load();
      const msg = { id: randomUUID(), name, text, ending: ending || null, at: Date.now() };
      all.push(msg);
      if (all.length > WALL_CAP) all.splice(0, all.length - WALL_CAP);
      await persist();
      return msg;
    }
  };
}
