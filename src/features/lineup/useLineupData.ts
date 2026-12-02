import { useMemo } from "react";
import { useTeamStore } from "@/store/useTeamStore";
import { buildCandidates } from "@/lib/suggest/candidates";
import { EVENTS, scoreCandidate, type EventCode, type ScoredCandidate } from "@/lib/suggest/suggestLineup";
import { COUNTING_SLOTS, type LineupSlots } from "@/lib/lineup/rules";
import type { DbAthlete } from "@/lib/api/athletes";

export type LineupData = {
  athletesById: Map<string, DbAthlete>;
  activeAthletes: DbAthlete[];
  candidates: ReturnType<typeof buildCandidates>;
  /** Expected-score projection for athlete on event, or null. */
  projection: (athleteId: string, event: EventCode) => ScoredCandidate | null;
};

export function useLineupData(): LineupData {
  const athletes = useTeamStore((s) => s.athletes);
  const stats = useTeamStore((s) => s.stats);
  const projections = useTeamStore((s) => s.projections);

  return useMemo(() => {
    const candidates = buildCandidates(athletes, stats, projections);
    const scored = new Map<string, ScoredCandidate>();
    for (const c of candidates) {
      const s = scoreCandidate(c, "expected");
      if (s) scored.set(`${c.athleteId}|${c.event}`, s);
    }
    return {
      athletesById: new Map(athletes.map((a) => [a.id, a])),
      activeAthletes: athletes.filter((a) => a.is_active),
      candidates,
      projection: (athleteId, event) => scored.get(`${athleteId}|${event}`) ?? null,
    };
  }, [athletes, stats, projections]);
}

/** Projected totals for the counting slots of a lineup. */
export function projectedTotals(slots: LineupSlots, data: LineupData) {
  const byEvent = {} as Record<EventCode, number>;
  let missing = 0;
  for (const e of EVENTS) {
    byEvent[e] = 0;
    for (const id of slots[e].slice(0, COUNTING_SLOTS)) {
      if (!id) continue;
      const p = data.projection(id, e);
      if (p) byEvent[e] += p.mean;
      else missing++;
    }
  }
  const total = EVENTS.reduce((s, e) => s + byEvent[e], 0);
  return { byEvent, total, missing };
}
