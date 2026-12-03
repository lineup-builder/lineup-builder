import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PromptDialog } from "@/components/PromptDialog";
import { useTeam } from "@/hooks/useTeam";
import { hrefFor } from "@/hooks/useHashRoute";
import { useTeamStore } from "@/store/useTeamStore";
import { EVENT_NAMES, currentSeasonYear, fmtDate, fmtScore, lastName } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import { EVENTS } from "@/lib/suggest/suggestLineup";
import { getCompetitionRoutines, type DbRoutine } from "@/lib/api/routines";

const TYPE_LABEL: Record<string, string> = {
  dual: "Dual",
  tri: "Tri-meet",
  quad: "Quad",
  invitational: "Invitational",
  conference: "Conference",
  national: "National",
  individual: "Individual",
  intrasquad: "Intrasquad",
  practice: "Practice",
  other: "Other",
};

type MeetsViewProps = { competitionId?: string; season?: number };

export function MeetsView({ competitionId, season }: MeetsViewProps) {
  if (competitionId) return <MeetDetail competitionId={competitionId} />;
  return <MeetList seasonYear={season} />;
}

function MeetList({ seasonYear }: { seasonYear?: number }) {
  const seasons = useTeamStore((s) => s.seasons);
  const allCompetitions = useTeamStore((s) => s.competitions);
  const { canEdit } = useTeam();
  const [confirmNew, setConfirmNew] = useState(false);
  // Default to the current (newest) season.
  const selected = seasons.find((s) => s.year === seasonYear) ?? seasons[0];
  const competitions = allCompetitions.filter((c) => c.season_id === selected?.id);
  const nextYear = seasons[0] ? seasons[0].year + 1 : currentSeasonYear();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Meets</h1>
        {seasons.length > 0 && (
          <select
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={selected?.year}
            onChange={(e) => (window.location.hash = hrefFor({ view: "meets", season: Number(e.target.value) }))}
            aria-label="Season"
          >
            {seasons.map((s, i) => (
              <option key={s.id} value={s.year}>
                {s.name}
                {i === 0 ? " (current)" : ""}
              </option>
            ))}
          </select>
        )}
        {canEdit && (
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => setConfirmNew(true)}>
            <Plus /> New season
          </Button>
        )}
      </div>
      <PromptDialog
        open={confirmNew}
        onOpenChange={setConfirmNew}
        title={`Start the ${nextYear} season?`}
        description={`New meets go in the ${nextYear} season. Until its first meet that isn't practice or intrasquad, athletes' stats use their ${nextYear} scores where they have them, otherwise their ${nextYear - 1} meet scores.`}
        confirmLabel={`Start ${nextYear} season`}
        onConfirm={() =>
          void useTeamStore
            .getState()
            .startNewSeason()
            .then(() => (window.location.hash = hrefFor({ view: "meets" })))
        }
      />
      {competitions.length === 0 ? (
        <p className="text-muted-foreground">
          {selected ? `No meets in the ${selected.name} yet.` : "No seasons yet. Start one to record meets."}
        </p>
      ) : (
        <Card className="gap-0 py-0">
          <CardContent className="p-0">
            <ul>
              {competitions.map((c) => (
                <li key={c.id} className="border-b border-border last:border-0">
                  <a
                    href={hrefFor({ view: "meets", competitionId: c.id })}
                    className="flex min-h-11 items-center gap-3 px-3 py-3 hover:bg-secondary"
                  >
                    <span className="hidden w-28 shrink-0 text-sm text-muted-foreground md:block">{fmtDate(c.date)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{c.name}</span>
                      <span className="block text-xs text-muted-foreground md:hidden">
                        {[fmtDate(c.date), TYPE_LABEL[c.meet_type], c.notes?.split(".")[0]].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <Badge variant="secondary" className="hidden md:inline-flex">
                      {TYPE_LABEL[c.meet_type]}
                    </Badge>
                    <span className="hidden w-24 text-sm text-muted-foreground md:block">{c.notes?.split(".")[0] ?? ""}</span>
                    <span className="w-20 shrink-0 text-right font-bold tabular-nums">
                      {c.team_score ? fmtScore(c.team_score, 2) : ""}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function MeetDetail({ competitionId }: { competitionId: string }) {
  const meet = useTeamStore((s) => s.competitions.find((c) => c.id === competitionId));
  const meetSeason = useTeamStore((s) => s.seasons.find((x) => x.id === meet?.season_id));
  const allRoutines = useTeamStore((s) => s.routines);
  const seasonId = useTeamStore((s) => s.seasonId);
  const athletes = useTeamStore((s) => s.athletes);
  const names = useMemo(() => new Map(athletes.map((a) => [a.id, a.name])), [athletes]);
  // Only the current season is preloaded; older meets are fetched on demand.
  const inSeason = meet?.season_id === seasonId;
  const [older, setOlder] = useState<DbRoutine[]>([]);
  useEffect(() => {
    if (inSeason) return;
    let cancelled = false;
    getCompetitionRoutines(competitionId)
      .then((rows) => !cancelled && setOlder(rows))
      .catch((err: Error) => !cancelled && useTeamStore.setState({ error: err.message }));
    return () => {
      cancelled = true;
    };
  }, [competitionId, inSeason]);
  const routines = useMemo(
    () => (inSeason ? allRoutines.filter((r) => r.competition_id === competitionId) : older),
    [inSeason, allRoutines, competitionId, older]
  );

  if (!meet) return <p className="text-muted-foreground">Meet not found.</p>;

  return (
    <div className="space-y-4">
      <a
        href={hrefFor({ view: "meets", season: meetSeason?.year })}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {meetSeason ? `${meetSeason.name} meets` : "All meets"}
      </a>
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-bold">{meet.name}</h1>
        <span className="text-muted-foreground">{fmtDate(meet.date)}</span>
        <Badge variant="secondary">{TYPE_LABEL[meet.meet_type]}</Badge>
        {meet.team_score && (
          <span className="ml-auto text-3xl font-bold tabular-nums">{fmtScore(meet.team_score, 3)}</span>
        )}
      </div>
      {meet.notes && <p className="text-sm text-muted-foreground">{meet.notes}</p>}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {EVENTS.map((e) => {
          const list = routines
            .filter((r) => r.event === e)
            .sort((a, b) => (a.lineup_position ?? 99) - (b.lineup_position ?? 99) || b.final_score - a.final_score);
          const counted = list.filter((r) => r.status === "counted");
          return (
            <Card key={e} className="gap-0 py-0">
              <CardContent className="p-3">
                <div className="mb-2 flex items-baseline justify-between">
                  <h3 className="font-bold">
                    <span className="text-brand">{e}</span>{" "}
                    <span className="text-sm font-medium text-muted-foreground">{EVENT_NAMES[e]}</span>
                  </h3>
                  {counted.length > 0 && (
                    <span className="font-bold tabular-nums">
                      {fmtScore(counted.reduce((s, r) => s + r.final_score, 0), 3)}
                    </span>
                  )}
                </div>
                {list.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No routines.</p>
                ) : (
                  <table className="w-full text-sm tabular-nums">
                    <thead className="text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="font-medium">Athlete</th>
                        <th className="text-right font-medium">D</th>
                        <th className="text-right font-medium">E</th>
                        <th className="text-right font-medium">Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((r) => (
                        <tr key={r.id} className={cn(r.status !== "counted" && "text-muted-foreground")}>
                          <td className="truncate py-0.5">
                            <a href={hrefFor({ view: "athletes", athleteId: r.athlete_id })} className="hover:underline">
                              {lastName(names.get(r.athlete_id) ?? "?")}
                            </a>
                            {r.status === "aa_extra" && <span className="text-xs"> (AA)</span>}
                            {r.stick_bonus > 0 && <span className="text-xs"> +stick</span>}
                            {r.neutral_deductions > 0 && <span className="text-xs"> −{r.neutral_deductions} ND</span>}
                          </td>
                          <td className="text-right">{fmtScore(r.d_score, 1)}</td>
                          <td className="text-right">{fmtScore(r.e_score)}</td>
                          <td className="text-right font-semibold">{fmtScore(r.final_score)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
