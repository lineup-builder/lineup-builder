import { useMemo } from "react";
import { cn } from "@/lib/utils/cn";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTeam } from "@/hooks/useTeam";
import { hrefFor } from "@/hooks/useHashRoute";
import { useTeamStore } from "@/store/useTeamStore";
import { EVENT_NAMES, classLabel, fmtDate, fmtScore } from "@/lib/format";
import { EVENTS } from "@/lib/suggest/suggestLineup";
import { ProjectionInput } from "./ProjectionInput";

const STATUS_LABEL: Record<string, string> = {
  counted: "Counted",
  aa_extra: "Extra AA",
  exhibition: "Exhibition",
  individual: "Individual",
};

export function AthleteDetail({ athleteId }: { athleteId: string }) {
  const athlete = useTeamStore((s) => s.athletes.find((a) => a.id === athleteId));
  const stats = useTeamStore((s) => s.stats.get(athleteId));
  const allRoutines = useTeamStore((s) => s.routines);
  const projections = useTeamStore((s) => s.projections);
  const { canEdit } = useTeam();

  const routines = useMemo(
    () =>
      allRoutines
        .filter((r) => r.athlete_id === athleteId)
        .sort(
          (a, b) =>
            b.competitions.date.localeCompare(a.competitions.date) ||
            EVENTS.indexOf(a.event) - EVENTS.indexOf(b.event)
        ),
    [allRoutines, athleteId]
  );

  if (!athlete) {
    return <p className="text-muted-foreground">Athlete not found.</p>;
  }

  return (
    <div className="space-y-4">
      <a href={hrefFor({ view: "athletes" })} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All athletes
      </a>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{athlete.name}</h1>
        <Badge variant="secondary">{classLabel(athlete.grad_year)}</Badge>
        {!athlete.is_active && <Badge variant="outline">Former</Badge>}
        {athlete.hometown && <span className="text-sm text-muted-foreground">{athlete.hometown}</span>}
        {canEdit && (
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => void useTeamStore.getState().setAthleteActive(athlete.id, !athlete.is_active)}
          >
            {athlete.is_active ? "Mark as former" : "Mark as active"}
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {EVENTS.map((e) => {
          const s = stats?.[e];
          const projection = projections.find((p) => p.athlete_id === athleteId && p.event === e);
          return (
            <Card key={e} className="gap-0 py-0">
              <CardContent className="space-y-2 p-3">
                <div className="flex items-baseline justify-between">
                  <h3 className="font-bold">
                    {e} <span className="text-sm font-normal text-muted-foreground">{EVENT_NAMES[e]}</span>
                  </h3>
                  <span className="text-lg font-bold tabular-nums">{s ? fmtScore(s.avg_score, 2) : "—"}</span>
                </div>
                {s ? (
                  <dl className="grid grid-cols-4 gap-1 text-center text-xs">
                    {[
                      ["Best", fmtScore(s.best, 2)],
                      ["Avg D", s.d_score ? fmtScore(s.d_score, 1) : "—"],
                      ["Hit", `${s.consistency}%`],
                      ["Routines", String(s.routines)],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded bg-secondary p-1">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-semibold tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-xs text-muted-foreground">No meet scores on this event.</p>
                )}
                <ProjectionInput
                  athleteId={athleteId}
                  event={e}
                  value={projection ? Number(projection.projected_score) : null}
                  disabled={!canEdit}
                />
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="gap-0 py-0">
        <CardContent className="overflow-x-auto p-0">
          <h2 className="px-3 pt-3 font-bold">Routine history (current season)</h2>
          {routines.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">No routines recorded.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-muted-foreground">
                <tr>
                  {["Date", "Meet", "Event", "D", "E", "ND", "SB", "Score", ""].map((h, i) => (
                    <th key={h} className={cn("px-3 py-2 font-medium", i >= 3 && i <= 7 && "text-right")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {routines.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="whitespace-nowrap px-3 py-1.5">{fmtDate(r.competitions.date)}</td>
                    <td className="px-3 py-1.5">
                      <a href={hrefFor({ view: "meets", competitionId: r.competition_id })} className="hover:underline">
                        {r.competitions.name}
                      </a>
                    </td>
                    <td className="px-3 py-1.5">{r.event}</td>
                    <td className="px-3 py-1.5 text-right">{fmtScore(r.d_score, 1)}</td>
                    <td className="px-3 py-1.5 text-right">{fmtScore(r.e_score)}</td>
                    <td className="px-3 py-1.5 text-right">{r.neutral_deductions ? fmtScore(r.neutral_deductions, 1) : ""}</td>
                    <td className="px-3 py-1.5 text-right">{r.stick_bonus ? fmtScore(r.stick_bonus, 1) : ""}</td>
                    <td className="px-3 py-1.5 text-right font-semibold">{fmtScore(r.final_score)}</td>
                    <td className="px-3 py-1.5 text-xs text-muted-foreground">
                      {r.status ? STATUS_LABEL[r.status] : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
