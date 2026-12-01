import type { DbAthlete } from "@/lib/api/athletes";
import type { DbProjection } from "@/lib/api/projections";
import type { EventStats } from "@/lib/utils/stats";
import { EVENTS, scoreCandidate, type Candidate, type EventCode, type ScoredCandidate } from "./suggestLineup";

/** Suggestion candidates for active athletes from routine stats + projections. */
export function buildCandidates(
  athletes: DbAthlete[],
  stats: Map<string, Record<string, EventStats>>,
  projections: DbProjection[]
): Candidate[] {
  const projectionByKey = new Map(projections.map((p) => [`${p.athlete_id}|${p.event}`, p]));
  const candidates: Candidate[] = [];
  for (const a of athletes) {
    if (!a.is_active) continue;
    for (const event of EVENTS) {
      const s = stats.get(a.id)?.[event];
      const p = projectionByKey.get(`${a.id}|${event}`);
      if (!s && !p) continue;
      candidates.push({
        athleteId: a.id,
        event,
        dataMean: s ? s.avg_score : null,
        routines: s?.routines ?? 0,
        sd: s?.sd ?? 0,
        projection: p ? Number(p.projected_score) : null,
      });
    }
  }
  return candidates;
}

/** Expected-score view of one athlete on one event (null if no data/projection). */
export function projectedFor(
  candidates: Candidate[],
  athleteId: string,
  event: EventCode
): ScoredCandidate | null {
  const c = candidates.find((x) => x.athleteId === athleteId && x.event === event);
  return c ? scoreCandidate(c, "expected") : null;
}
