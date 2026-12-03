// ─────────────────────────────────────────────────────────────
// GUIDE — scripted lines (the guaranteed fallback for the AI guide).
// Used by the server gateway AND by solo clients with no server.
// trigger: "room" (first entry in a room), "beat" (after a choice),
//          "collapse" (2033 monologue), "ending" (2046 epilogue)
// ─────────────────────────────────────────────────────────────
import { MUSEUM, BEATS, ENDINGS } from "./museum.js";

export const GUIDE_TRIGGERS = ["room", "beat", "collapse", "ending"];
export const MOODS = ["warm", "uneasy", "cold", "hostile"];

// Who is speaking for a given trigger and game state
export function guideSpeaker(trigger, game, beatId) {
  if (trigger === "ending") return "Épilogue";
  if (trigger === "collapse") return "ORACLE";
  if (trigger === "beat") return BEATS[beatId]?.speaker || "Guide";
  return game.phase === "PAST" ? "Guide" : "ORACLE";
}

// Default mood when the AI doesn't give one
export function defaultMood(trigger, game, roomIndex = 0) {
  if (trigger === "ending") return { ALLIANCE: "warm", FRAGILE: "uneasy", DOMINATION: "cold" }[game.ending] || "uneasy";
  if (trigger === "collapse") return "hostile";
  if (game.phase === "PAST") return roomIndex >= 2 ? "uneasy" : "warm";
  return game.scores.chaos >= 3 ? "hostile" : "cold";
}

// The last choice made for a beat (beat/collapse triggers)
export const choiceFor = (game, beatId) => game.choices.find((c) => c.beatId === beatId);

// Scripted lines. "room" returns [] because the room intro itself is always shown;
// the AI only adds flavour on top of it.
export function scriptedLines(trigger, game, { beatId } = {}) {
  switch (trigger) {
    case "beat": {
      const c = choiceFor(game, beatId);
      return c ? [...BEATS[beatId].fallback[c.optionId]] : [];
    }
    case "collapse": {
      const c = choiceFor(game, "B3");
      return [...MUSEUM.collapse.slice(1), ...(c ? BEATS.B3.fallback[c.optionId] : [])];
    }
    case "ending":
      return game.ending ? [...ENDINGS[game.ending].epilogue] : [];
    default:
      return [];
  }
}

export function scriptedGuide(trigger, game, params = {}) {
  return {
    lines: scriptedLines(trigger, game, params),
    mood: defaultMood(trigger, game, params.roomIndex),
    speaker: guideSpeaker(trigger, game, params.beatId),
    source: "script"
  };
}
