import { COUNTING_SLOTS, emptySlots, type LineupSlots } from "@/lib/lineup/rules";
import { EVENTS, type Suggestion } from "./suggestLineup";

/** Convert an engine suggestion into editable lineup slots. */
export function suggestionToSlots(s: Suggestion): LineupSlots {
  const slots = emptySlots();
  for (const e of EVENTS) {
    s.lineup[e].forEach((c, i) => (slots[e][i] = c.athleteId));
    s.extras[e].forEach((c, i) => (slots[e][COUNTING_SLOTS + i] = c.athleteId));
  }
  return slots;
}
