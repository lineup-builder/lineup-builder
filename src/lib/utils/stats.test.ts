import { describe, expect, it } from "vitest";
import type { RoutineWithMeet } from "@/lib/api/routines";
import { hasRegularSeasonStarted, routinesForStats } from "./stats";

let nextId = 0;
function routine(athlete: string, event: string, meetType: string, date = "2026-02-01"): RoutineWithMeet {
  nextId += 1;
  return {
    id: `r${nextId}`, athlete_id: athlete, event, final_score: 13,
    competitions: { date, meet_type: meetType, name: "meet", season_id: "s" },
  } as RoutineWithMeet;
}

describe("hasRegularSeasonStarted", () => {
  it("is false with only practice and intrasquad meets", () => {
    expect(hasRegularSeasonStarted([{ meet_type: "practice" }, { meet_type: "intrasquad" }])).toBe(false);
  });

  it("is true once any other meet type exists", () => {
    expect(hasRegularSeasonStarted([{ meet_type: "practice" }, { meet_type: "dual" }])).toBe(true);
  });

  it("is false with no meets", () => {
    expect(hasRegularSeasonStarted([])).toBe(false);
  });
});

describe("routinesForStats", () => {
  it("uses last season's meet scores when the athlete has none this season", () => {
    const last = [routine("a", "FX", "dual")];
    expect(routinesForStats([], last, false)).toEqual(last);
  });

  it("drops last season's practice routines", () => {
    const last = [routine("a", "FX", "practice"), routine("a", "FX", "dual")];
    expect(routinesForStats([], last, false)).toEqual([last[1]]);
  });

  it("replaces last season per athlete and event once there is a preseason score", () => {
    const current = [routine("a", "FX", "practice", "2027-01-05")];
    const lastFx = routine("a", "FX", "dual");
    const lastPh = routine("a", "PH", "dual");
    const otherAthlete = routine("b", "FX", "dual");
    expect(routinesForStats(current, [lastFx, lastPh, otherAthlete], false)).toEqual([
      ...current,
      lastPh,
      otherAthlete,
    ]);
  });

  it("uses only this season after the first regular-season meet", () => {
    const current = [routine("a", "FX", "dual", "2027-01-10")];
    expect(routinesForStats(current, [routine("b", "PH", "dual")], true)).toEqual(current);
  });
});
