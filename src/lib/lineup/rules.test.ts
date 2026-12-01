import { describe, expect, it } from "vitest";
import {
  assign,
  canAssign,
  emptySlots,
  rosterAthletes,
  rowsToSlots,
  slotsToRows,
  validateLineup,
  type LineupSlots,
} from "./rules";
import { EVENTS } from "@/lib/suggest/suggestLineup";

/** 12 distinct athletes spread over the counting slots. */
function fullRoster(): LineupSlots {
  let s = emptySlots();
  let n = 0;
  for (const e of EVENTS) {
    for (let i = 0; i < 4; i++) s = assign(s, e, i, `a${n++ % 12}`);
  }
  return s;
}

describe("lineup rules", () => {
  it("counts every athlete once toward the 12-athlete roster", () => {
    expect(rosterAthletes(fullRoster()).size).toBe(12);
  });

  it("blocks a 13th athlete but allows athletes already on the roster", () => {
    const s = fullRoster();
    expect(canAssign(s, "FX", 4, "new")).toEqual({ ok: false, reason: "Meet roster is full (12 athletes)" });
    expect(canAssign(s, "FX", 4, "a5").ok).toBe(true);
  });

  it("allows replacing an athlete who only appears in that slot", () => {
    let s = emptySlots();
    for (let i = 0; i < 12; i++) s = assign(s, EVENTS[i % 6], Math.floor(i / 6), `a${i}`);
    // a0 appears only at FX slot 0, so swapping in a 13th athlete there keeps 12.
    expect(canAssign(s, "FX", 0, "new").ok).toBe(true);
  });

  it("prevents duplicates within an event", () => {
    const s = assign(emptySlots(), "PH", 0, "x");
    expect(canAssign(s, "PH", 1, "x")).toEqual({ ok: false, reason: "Already in this event" });
    expect(canAssign(s, "SR", 0, "x").ok).toBe(true);
  });

  it("limits extra all-around slots to the allowed number", () => {
    const s = emptySlots();
    expect(canAssign(s, "VT", 5, "x").ok).toBe(false);
    expect(canAssign(s, "VT", 5, "x", { maxAthletes: 12, extrasPerEvent: 2 }).ok).toBe(true);
  });

  it("flags extras for athletes counting on fewer than 3 events", () => {
    let s = fullRoster();
    s = assign(s, "FX", 4, "a1"); // a1 counts on 2 events in fullRoster
    const issues = validateLineup(s);
    expect(issues.some((i) => i.event === "FX" && i.message.includes("at least 3"))).toBe(true);
  });

  it("round-trips through lineup_slots rows", () => {
    const s = assign(fullRoster(), "HB", 4, "a0");
    expect(rowsToSlots(slotsToRows(s))).toEqual(s);
  });
});
