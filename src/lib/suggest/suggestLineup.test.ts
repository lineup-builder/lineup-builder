import { describe, expect, it } from "vitest";
import {
  EVENTS,
  scoreCandidate,
  suggestLineup,
  type Candidate,
  type EventCode,
} from "./suggestLineup";

function cand(athleteId: string, event: EventCode, mean: number, sd = 0.3, routines = 6): Candidate {
  return { athleteId, event, dataMean: mean, routines, sd, projection: null };
}

/** Deterministic pseudo-random numbers for reproducible test data. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2 ** 31;
    return s / 2 ** 31;
  };
}

/** Exhaustive optimum for small instances. */
function bruteForce(cands: Candidate[], maxAthletes: number, perEvent: number): number {
  const ids = [...new Set(cands.map((c) => c.athleteId))];
  let best = -Infinity;
  for (let mask = 0; mask < 1 << ids.length; mask++) {
    const set = new Set(ids.filter((_, i) => mask & (1 << i)));
    if (set.size > maxAthletes) continue;
    let total = 0;
    for (const e of EVENTS) {
      const vals = cands
        .filter((c) => c.event === e && set.has(c.athleteId))
        .map((c) => c.dataMean as number)
        .sort((a, b) => b - a)
        .slice(0, perEvent);
      total += vals.reduce((s, v) => s + v, 0) - (perEvent - vals.length) * 100;
    }
    best = Math.max(best, total);
  }
  return best;
}

describe("suggestLineup", () => {
  it("fills 4 counting slots per event with at most 12 athletes", () => {
    const r = rng(1);
    const cands: Candidate[] = [];
    for (let a = 0; a < 25; a++) {
      for (const e of EVENTS) if (r() < 0.45) cands.push(cand(`a${a}`, e, 11 + r() * 3));
    }
    const s = suggestLineup(cands, { mode: "expected" });
    expect(s.athletes.length).toBeLessThanOrEqual(12);
    for (const e of EVENTS) {
      expect(s.lineup[e]).toHaveLength(4);
      expect(new Set(s.lineup[e].map((c) => c.athleteId)).size).toBe(4);
      for (const c of s.lineup[e]) expect(s.athletes).toContain(c.athleteId);
    }
  });

  it("matches the brute-force optimum on small instances", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const r = rng(seed);
      const cands: Candidate[] = [];
      for (let a = 0; a < 10; a++) {
        for (const e of EVENTS) if (r() < 0.5) cands.push(cand(`a${a}`, e, 11 + r() * 3));
      }
      const s = suggestLineup(cands, { mode: "expected", maxAthletes: 6, perEvent: 2, extrasPerEvent: 0 });
      const got = EVENTS.reduce(
        (t, e) => t + s.lineup[e].reduce((x, c) => x + c.mean, 0) - (2 - s.lineup[e].length) * 100,
        0
      );
      expect(got).toBeCloseTo(bruteForce(cands, 6, 2), 6);
    }
  });

  it("prefers a versatile athlete over specialists when the roster cap binds", () => {
    // 'aa' is solid everywhere; specialists are slightly better on one event each.
    const cands: Candidate[] = [];
    for (const e of EVENTS) {
      cands.push(cand("aa", e, 13.0));
      cands.push(cand(`spec-${e}`, e, 13.2));
      for (let i = 0; i < 3; i++) cands.push(cand(`core${i}`, e, 13.5));
    }
    // cap 4: 3 core + 1 more. 'aa' adds 13.0 x 6; any specialist only 13.2 once.
    const s = suggestLineup(cands, { mode: "expected", maxAthletes: 4, extrasPerEvent: 0 });
    expect(s.athletes).toContain("aa");
  });

  it("safe mode favors the consistent athlete", () => {
    const cands: Candidate[] = [];
    for (const e of EVENTS) {
      for (let i = 0; i < 3; i++) cands.push(cand(`core${e}${i}`, e, 13.5));
    }
    cands.push(cand("steady", "PH", 12.9, 0.1));
    cands.push(cand("volatile", "PH", 13.1, 1.2));
    const expected = suggestLineup(cands, { mode: "expected", extrasPerEvent: 0, maxAthletes: 20 });
    const safe = suggestLineup(cands, { mode: "safe", extrasPerEvent: 0, maxAthletes: 20 });
    expect(expected.lineup.PH.map((c) => c.athleteId)).toContain("volatile");
    expect(safe.lineup.PH.map((c) => c.athleteId)).toContain("steady");
    expect(safe.lineup.PH.map((c) => c.athleteId)).not.toContain("volatile");
  });

  it("respects locks and exclusions", () => {
    const cands: Candidate[] = [];
    for (const e of EVENTS) {
      for (let i = 0; i < 6; i++) cands.push(cand(`a${i}`, e, 12 + i * 0.2));
    }
    const s = suggestLineup(cands, {
      mode: "expected",
      excludedAthletes: ["a5"],
      lockedSlots: [{ athleteId: "a0", event: "FX" }],
      extrasPerEvent: 0,
    });
    expect(s.athletes).not.toContain("a5");
    expect(s.lineup.FX.map((c) => c.athleteId)).toContain("a0");
    expect(s.lineup.FX.find((c) => c.athleteId === "a0")?.locked).toBe(true);
    expect(s.lineup.PH.map((c) => c.athleteId)).not.toContain("a0");
  });

  it("uses projections for athletes without data and blends thin data", () => {
    const fresh: Candidate = {
      athleteId: "fresh", event: "VT", dataMean: null, routines: 0, sd: 0, projection: 13.4,
    };
    expect(scoreCandidate(fresh, "expected")).toMatchObject({ mean: 13.4, source: "projection" });
    const thin: Candidate = {
      athleteId: "thin", event: "VT", dataMean: 12.0, routines: 1, sd: 0, projection: 13.5,
    };
    // (12.0*1 + 13.5*2) / 3 = 13.0
    expect(scoreCandidate(thin, "expected")?.mean).toBeCloseTo(13.0, 6);
    expect(scoreCandidate(thin, "expected")?.source).toBe("blend");
    const none: Candidate = { athleteId: "x", event: "VT", dataMean: null, routines: 0, sd: 0, projection: null };
    expect(scoreCandidate(none, "expected")).toBeNull();
  });

  it("suggests extra all-around routines that complete an all-around", () => {
    const cands: Candidate[] = [];
    for (const e of EVENTS) {
      for (let i = 0; i < 4; i++) cands.push(cand(`s${e}${i}`, e, 13.6));
      cands.push(cand("aa", e, ["FX", "PH", "SR"].includes(e) ? 13.8 : 12.0));
    }
    // Cap high enough that "aa" only counts where he is best (FX, PH, SR).
    const s = suggestLineup(cands, { mode: "expected", maxAthletes: 25, extrasPerEvent: 1 });
    expect(s.lineup.VT.map((c) => c.athleteId)).not.toContain("aa");
    for (const e of ["VT", "PB", "HB"] as const) {
      expect(s.extras[e].map((c) => c.athleteId)).toEqual(["aa"]);
    }
  });
});
