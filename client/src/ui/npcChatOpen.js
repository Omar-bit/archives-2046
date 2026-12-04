// Opens the free AI conversation with a character (see NpcChat.jsx).
import { useStore } from "../state/store.js";

import { npcIdOf } from "./npcId.js";
export { npcIdOf };

const FEMALE = new Set(["nora_benali", "dr_aicha_diallo", "ines_okafor", "leila_haddad", "sana", "coach_sana"]);

// focus: [x, y, z] of the character's face for the conversation close-up
export function openNpcChat({ id, name, role, year, hello, fallback, color, focus }) {
  document.exitPointerLock?.();
  const cid = id || npcIdOf(name);
  useStore.setState({ encounter: null, npcChat: { id: cid, name, role, year, hello, fallback, color, focus, female: FEMALE.has(cid) } });
}
