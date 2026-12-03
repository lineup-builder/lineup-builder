import type { EventMetrics } from "@/lib/types/index.ts";
import type { RoutineWithMeet } from "@/lib/api/routines";

/** Practice and intrasquad scores count, but less than meet scores. */
export const PRACTICE_WEIGHT = 0.5;
/** Each older routine counts this much less than the next newer one. */
export const RECENCY_DECAY = 0.9;
/** A routine this far below the athlete's average is treated as a miss
 * (a fall costs 1.0) when the sheet doesn't say whether he fell. */
export const MISS_THRESHOLD = 1.0;

const PRACTICE_TYPES = new Set(["practice", "intrasquad"]);

/** True once the season has a meet that isn't practice or intrasquad. */
export function hasRegularSeasonStarted(competitions: { meet_type: string }[]): boolean {
  return competitions.some((c) => !PRACTICE_TYPES.has(c.meet_type));
}

/**
 * The routines stats are built from (fixed cutoff, see docs/ROADMAP.md).
 * Before the first regular-season meet, an athlete/event with no score this
 * season falls back to last season's meet scores; any score this season
 * (practice included) replaces them. After that meet, only this season counts.
 */
export function routinesForStats(
  current: RoutineWithMeet[],
  lastSeason: RoutineWithMeet[],
  regularSeasonStarted: boolean
): RoutineWithMeet[] {
  if (regularSeasonStarted) return current;
  const key = (r: RoutineWithMeet) => `${r.athlete_id}|${r.event}`;
  const covered = new Set(current.map(key));
  return [
    ...current,
    ...lastSeason.filter((r) => !PRACTICE_TYPES.has(r.competitions.meet_type) && !covered.has(key(r))),
  ];
}

export type EventStats = EventMetrics & {
  routines: number;
  best: number;
  /** Sample standard deviation of final scores (0 with fewer than 2 routines). */
  sd: number;
};

function weightedMean(values: { value: number; weight: number }[]): number | null {
  const total = values.reduce((s, v) => s + v.weight, 0);
  if (total === 0) return null;
  return values.reduce((s, v) => s + v.value * v.weight, 0) / total;
}

/**
 * Per-athlete, per-event metrics from routine history.
 *   avg_score   recency- and meet-type-weighted average final score
 *   d_score     weighted average D score (0 when no sheet has D recorded)
 *   consistency % of routines hit (no recorded fall, not a big miss)
 */
export function computeAthleteEventStats(
  routines: RoutineWithMeet[]
): Map<string, Record<string, EventStats>> {
  const grouped = new Map<string, RoutineWithMeet[]>();
  for (const r of routines) {
    const key = `${r.athlete_id}|${r.event}`;
    const list = grouped.get(key) ?? [];
    list.push(r);
    grouped.set(key, list);
  }

  const result = new Map<string, Record<string, EventStats>>();
  for (const [key, list] of grouped) {
    const [athleteId, event] = key.split("|");
    const sorted = [...list].sort((a, b) =>
      b.competitions.date.localeCompare(a.competitions.date)
    );
    const weighted = sorted.map((r, i) => ({
      r,
      weight:
        RECENCY_DECAY ** i *
        (PRACTICE_TYPES.has(r.competitions.meet_type) ? PRACTICE_WEIGHT : 1),
    }));

    const avg = weightedMean(weighted.map(({ r, weight }) => ({ value: r.final_score, weight })));
    const avgD = weightedMean(
      weighted
        .filter(({ r }) => r.d_score !== null)
        .map(({ r, weight }) => ({ value: r.d_score as number, weight }))
    );
    const plainAvg = list.reduce((s, r) => s + r.final_score, 0) / list.length;
    const sd =
      list.length > 1
        ? Math.sqrt(
            list.reduce((s, r) => s + (r.final_score - plainAvg) ** 2, 0) / (list.length - 1)
          )
        : 0;
    const hits = list.filter((r) =>
      r.fell === null ? r.final_score >= plainAvg - MISS_THRESHOLD : !r.fell
    ).length;

    const perAthlete = result.get(athleteId) ?? {};
    perAthlete[event] = {
      avg_score: Number((avg ?? 0).toFixed(3)),
      d_score: Number((avgD ?? 0).toFixed(1)),
      consistency: Math.round((hits / list.length) * 100),
      routines: list.length,
      best: Math.max(...list.map((r) => r.final_score)),
      sd: Number(sd.toFixed(3)),
    };
    result.set(athleteId, perAthlete);
  }
  return result;
}
