// Opens the free AI conversation with a character (see NpcChat.jsx).
import { useStore } from "../state/store.js";

export const npcIdOf = (name) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");

export function openNpcChat({ id, name, role, year, hello, fallback, color }) {
  document.exitPointerLock?.();
  useStore.setState({ encounter: null, npcChat: { id: id || npcIdOf(name), name, role, year, hello, fallback, color } });
}
