/**
 * Lineup suggestion engine (NCAA 2025-26 men's format).
 *
 * Picks up to `maxAthletes` (12) athletes and, for each of the six events,
 * the `perEvent` (4) of them whose routines count, maximizing the team total
 * under the chosen mode:
 *   expected  value = projected mean score
 *   safe      value = mean - SAFE_SD_WEIGHT * spread (penalizes volatile routines)
 *
 * The 12-athlete cap couples the events together, so the search is a greedy
 * build followed by swap-based local search from several starting points.
 * Problem sizes are tiny (~25 athletes), so this runs in milliseconds.
 */

export const EVENTS = ["FX", "PH", "SR", "VT", "PB", "HB"] as const;
export type EventCode = (typeof EVENTS)[number];

export type SuggestMode = "expected" | "safe";

/** How much of a routine's spread the "safe" mode subtracts. */
export const SAFE_SD_WEIGHT = 1.0;
/** Spread assumed when we have fewer than 3 routines (or only a projection). */
export const DEFAULT_SD = 0.6;
/** A coach projection counts like this many real routines when blended. */
export const PROJECTION_WEIGHT = 2;

export type Candidate = {
  athleteId: string;
  event: EventCode;
  /** Weighted average from competition history, if any. */
  dataMean: number | null;
  /** Number of competition routines behind dataMean. */
  routines: number;
  /** Sample standard deviation of competition scores. */
  sd: number;
  /** Coach-entered projected score, if any. */
  projection: number | null;
};

export type CandidateSource = "data" | "projection" | "blend";

export type ScoredCandidate = Candidate & {
  mean: number;
  spread: number;
  value: number;
  source: CandidateSource;
};

export type SuggestOptions = {
  mode: SuggestMode;
  maxAthletes?: number;
  perEvent?: number;
  /** Extra all-around routines allowed per event (1 regular season, 2 at conference). */
  extrasPerEvent?: number;
  /** Athletes unavailable for this meet (injured, travel, ...). */
  excludedAthletes?: string[];
  /** Specific athlete/event combinations to keep out. */
  excludedSlots?: { athleteId: string; event: EventCode }[];
  /** Athlete/event combinations that must be in the counting lineup. */
  lockedSlots?: { athleteId: string; event: EventCode }[];
};

export type SuggestedSlot = ScoredCandidate & { locked: boolean };

export type Suggestion = {
  mode: SuggestMode;
  athletes: string[];
  lineup: Record<EventCode, SuggestedSlot[]>;
  /** Extra all-around routines (do not count toward the team score). */
  extras: Record<EventCode, ScoredCandidate[]>;
  /** Projected team score from means of counting routines. */
  projectedTotal: number;
  eventTotals: Record<EventCode, number>;
  /** Best candidates left out, per event, for coach review. */
  alternates: Record<EventCode, ScoredCandidate[]>;
  warnings: string[];
};

export function scoreCandidate(c: Candidate, mode: SuggestMode): ScoredCandidate | null {
  let mean: number;
  let source: CandidateSource;
  if (c.dataMean !== null && c.routines > 0) {
    if (c.projection !== null && c.routines < 3) {
      mean =
        (c.dataMean * c.routines + c.projection * PROJECTION_WEIGHT) /
        (c.routines + PROJECTION_WEIGHT);
      source = "blend";
    } else {
      mean = c.dataMean;
      source = "data";
    }
  } else if (c.projection !== null) {
    mean = c.projection;
    source = "projection";
  } else {
    return null;
  }
  const spread = c.routines >= 3 ? c.sd : Math.max(c.sd, DEFAULT_SD);
  const value = mode === "safe" ? mean - SAFE_SD_WEIGHT * spread : mean;
  return { ...c, mean, spread, value, source };
}

type Pool = Map<EventCode, ScoredCandidate[]>;

function emptyByEvent<T>(): Record<EventCode, T[]> {
  return { FX: [], PH: [], SR: [], VT: [], PB: [], HB: [] };
}

/** Best counting lineup for a fixed athlete set; returns objective and picks. */
function evaluate(
  set: Set<string>,
  pool: Pool,
  locked: Map<EventCode, Set<string>>,
  perEvent: number
): { objective: number; picks: Record<EventCode, ScoredCandidate[]> } {
  const picks = emptyByEvent<ScoredCandidate>();
  let objective = 0;
  for (const event of EVENTS) {
    const lockedHere = locked.get(event) ?? new Set<string>();
    const available = (pool.get(event) ?? []).filter((c) => set.has(c.athleteId));
    const forced = available.filter((c) => lockedHere.has(c.athleteId));
    const rest = available.filter((c) => !lockedHere.has(c.athleteId));
    const chosen = [...forced, ...rest].slice(0, perEvent);
    picks[event] = chosen;
    objective += chosen.reduce((s, c) => s + c.value, 0);
    // Strongly prefer filling every counting slot.
    objective -= (perEvent - chosen.length) * 100;
  }
  return { objective, picks };
}

function localSearch(
  start: Set<string>,
  allAthletes: string[],
  mustInclude: Set<string>,
  pool: Pool,
  locked: Map<EventCode, Set<string>>,
  perEvent: number,
  maxAthletes: number
): { set: Set<string>; objective: number } {
  let set = new Set(start);
  let best = evaluate(set, pool, locked, perEvent).objective;
  for (let iter = 0; iter < 200; iter++) {
    let improved: { set: Set<string>; objective: number } | null = null;
    const outside = allAthletes.filter((a) => !set.has(a));
    // Add while there is room
    if (set.size < maxAthletes) {
      for (const b of outside) {
        const next = new Set(set).add(b);
        const o = evaluate(next, pool, locked, perEvent).objective;
        if (o > best + 1e-9 && (!improved || o > improved.objective)) improved = { set: next, objective: o };
      }
    }
    // Swap one in, one out
    for (const a of set) {
      if (mustInclude.has(a)) continue;
      for (const b of outside) {
        const next = new Set(set);
        next.delete(a);
        next.add(b);
        const o = evaluate(next, pool, locked, perEvent).objective;
        if (o > best + 1e-9 && (!improved || o > improved.objective)) improved = { set: next, objective: o };
      }
    }
    if (!improved) break;
    set = improved.set;
    best = improved.objective;
  }
  return { set, objective: best };
}

export function suggestLineup(candidates: Candidate[], options: SuggestOptions): Suggestion {
  const maxAthletes = options.maxAthletes ?? 12;
  const perEvent = options.perEvent ?? 4;
  const extrasPerEvent = options.extrasPerEvent ?? 1;
  const excludedAthletes = new Set(options.excludedAthletes ?? []);
  const excludedSlots = new Set(
    (options.excludedSlots ?? []).map((s) => `${s.athleteId}|${s.event}`)
  );
  const warnings: string[] = [];

  const pool: Pool = new Map();
  for (const c of candidates) {
    if (excludedAthletes.has(c.athleteId) || excludedSlots.has(`${c.athleteId}|${c.event}`)) continue;
    const scored = scoreCandidate(c, options.mode);
    if (!scored) continue;
    const list = pool.get(c.event) ?? [];
    list.push(scored);
    pool.set(c.event, list);
  }
  for (const list of pool.values()) list.sort((a, b) => b.value - a.value);

  const locked = new Map<EventCode, Set<string>>();
  const mustInclude = new Set<string>();
  for (const l of options.lockedSlots ?? []) {
    if (excludedAthletes.has(l.athleteId)) continue;
    if (!(pool.get(l.event) ?? []).some((c) => c.athleteId === l.athleteId)) {
      warnings.push(`Locked athlete has no score or projection on ${l.event}; lock ignored.`);
      continue;
    }
    const set = locked.get(l.event) ?? new Set<string>();
    set.add(l.athleteId);
    locked.set(l.event, set);
    mustInclude.add(l.athleteId);
  }
  for (const [event, set] of locked) {
    if (set.size > perEvent) warnings.push(`More than ${perEvent} athletes locked on ${event}.`);
  }
  if (mustInclude.size > maxAthletes) warnings.push(`More than ${maxAthletes} athletes locked.`);

  const allAthletes = [...new Set([...pool.values()].flat().map((c) => c.athleteId))];

  // Starting points: (1) greedy marginal-gain build, (2) top-N per event union.
  const starts: Set<string>[] = [];
  const greedy = new Set(mustInclude);
  while (greedy.size < maxAthletes) {
    let bestGain = 0;
    let bestAthlete: string | null = null;
    const base = evaluate(greedy, pool, locked, perEvent).objective;
    for (const a of allAthletes) {
      if (greedy.has(a)) continue;
      const gain = evaluate(new Set(greedy).add(a), pool, locked, perEvent).objective - base;
      if (gain > bestGain) {
        bestGain = gain;
        bestAthlete = a;
      }
    }
    if (!bestAthlete) break;
    greedy.add(bestAthlete);
  }
  starts.push(greedy);
  for (const depth of [2, 3, 4]) {
    const s = new Set(mustInclude);
    for (const event of EVENTS) {
      for (const c of (pool.get(event) ?? []).slice(0, depth)) {
        if (s.size < maxAthletes) s.add(c.athleteId);
      }
    }
    starts.push(s);
  }

  let best = { set: new Set<string>(), objective: -Infinity };
  for (const s of starts) {
    const r = localSearch(s, allAthletes, mustInclude, pool, locked, perEvent, maxAthletes);
    if (r.objective > best.objective) best = r;
  }

  // Drop athletes who ended up in no counting slot (they would waste roster spots).
  const { picks } = evaluate(best.set, pool, locked, perEvent);
  const used = new Set(EVENTS.flatMap((e) => picks[e].map((c) => c.athleteId)));

  const lineup = emptyByEvent<SuggestedSlot>();
  const eventTotals = { FX: 0, PH: 0, SR: 0, VT: 0, PB: 0, HB: 0 } as Record<EventCode, number>;
  const alternates = emptyByEvent<ScoredCandidate>();
  for (const event of EVENTS) {
    const lockedHere = locked.get(event) ?? new Set<string>();
    lineup[event] = picks[event].map((c) => ({ ...c, locked: lockedHere.has(c.athleteId) }));
    eventTotals[event] = picks[event].reduce((s, c) => s + c.mean, 0);
    if (picks[event].length < perEvent) {
      warnings.push(`Only ${picks[event].length} athletes available on ${event}.`);
    }
    const chosen = new Set(picks[event].map((c) => c.athleteId));
    alternates[event] = (pool.get(event) ?? []).filter((c) => !chosen.has(c.athleteId)).slice(0, 3);
  }

  // Extra all-around routines: athletes already competing on >= 3 events may
  // do the remaining events outside the lineup. Prefer completing all six.
  const extras = emptyByEvent<ScoredCandidate>();
  if (extrasPerEvent > 0) {
    const eventsByAthlete = new Map<string, EventCode[]>();
    for (const event of EVENTS) {
      for (const c of picks[event]) {
        eventsByAthlete.set(c.athleteId, [...(eventsByAthlete.get(c.athleteId) ?? []), event]);
      }
    }
    const aaCandidates = [...eventsByAthlete.entries()]
      .filter(([, evs]) => evs.length >= 3 && evs.length < 6)
      .filter(([id, evs]) =>
        EVENTS.filter((e) => !evs.includes(e)).every((e) =>
          (pool.get(e) ?? []).some((c) => c.athleteId === id)
        )
      )
      .sort((a, b) => b[1].length - a[1].length);
    for (const [id, evs] of aaCandidates) {
      const missing = EVENTS.filter((e) => !evs.includes(e));
      if (missing.every((e) => extras[e].length < extrasPerEvent)) {
        for (const e of missing) {
          extras[e].push((pool.get(e) ?? []).find((c) => c.athleteId === id)!);
        }
      }
    }
  }

  return {
    mode: options.mode,
    athletes: [...used],
    lineup,
    extras,
    projectedTotal: EVENTS.reduce((s, e) => s + eventTotals[e], 0),
    eventTotals,
    alternates,
    warnings,
  };
}
