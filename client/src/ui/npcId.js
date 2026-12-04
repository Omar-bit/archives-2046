// Stable id for a character from its display name: "Dr Elias Morel" -> "dr_elias_morel".
export const npcIdOf = (name) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");
