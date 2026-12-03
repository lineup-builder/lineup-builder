import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useTeam } from "@/hooks/useTeam";
import { hrefFor } from "@/hooks/useHashRoute";
import { useTeamStore } from "@/store/useTeamStore";
import { classLabel, currentSeasonYear, fmtScore } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import { EVENTS, type EventCode } from "@/lib/suggest/suggestLineup";
import { useLineupData } from "@/features/lineup/useLineupData";
import { AthleteDetail } from "./AthleteDetail";

type SortKey = "name" | EventCode;

export function AthletesView({ athleteId }: { athleteId?: string }) {
  const athletes = useTeamStore((s) => s.athletes);
  const stats = useTeamStore((s) => s.stats);
  const { canEdit } = useTeam();
  const data = useLineupData();
  const [showFormer, setShowFormer] = useState(false);
  const [sort, setSort] = useState<SortKey>("name");
  const [newName, setNewName] = useState("");
  const [newClass, setNewClass] = useState("Fr.");

  const rows = useMemo(() => {
    const list = athletes.filter((a) => showFormer || a.is_active);
    return list.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      return (data.projection(b.id, sort)?.mean ?? -1) - (data.projection(a.id, sort)?.mean ?? -1);
    });
  }, [athletes, showFormer, sort, data]);

  if (athleteId) return <AthleteDetail athleteId={athleteId} />;

  const addAthlete = () => {
    if (!newName.trim()) return;
    const yearsLeft = ["Sr.", "Jr.", "So.", "Fr."].indexOf(newClass);
    void useTeamStore.getState().addAthlete(newName, currentSeasonYear() + Math.max(yearsLeft, 0));
    setNewName("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Athletes</h1>
        <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={showFormer}
            onChange={(e) => setShowFormer(e.target.checked)}
          />
          Show former athletes
        </label>
      </div>
      <p className="text-sm text-muted-foreground">
        Projected score per event (weighted average of this season's scores, or coach projection marked *). Until
        the first regular-season meet, an event with no score this season uses last season's meets. Tap a column
        to sort, tap an athlete for history and projections.
      </p>

      <Card className="gap-0 py-0">
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-muted-foreground">
              <tr>
                {(["name", ...EVENTS] as SortKey[]).map((k) => (
                  <th key={k} className={cn("px-3 py-2 font-medium", k === "name" ? "sticky left-0 bg-card" : "text-right")}>
                    <button
                      type="button"
                      onClick={() => setSort(k)}
                      className={cn(sort === k && "text-foreground underline underline-offset-4")}
                    >
                      {k === "name" ? "Athlete" : k}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className={cn("border-b border-border last:border-0", !a.is_active && "text-muted-foreground")}>
                  <td className="sticky left-0 whitespace-nowrap bg-card px-3 py-2">
                    <a href={hrefFor({ view: "athletes", athleteId: a.id })} className="font-medium hover:underline">
                      {a.name}
                    </a>{" "}
                    <span className="text-xs text-muted-foreground">{classLabel(a.grad_year)}</span>
                  </td>
                  {EVENTS.map((e) => {
                    const p = data.projection(a.id, e);
                    const n = stats.get(a.id)?.[e]?.routines;
                    return (
                      <td key={e} className="px-3 py-2 text-right tabular-nums">
                        {p ? (
                          <>
                            {fmtScore(p.mean, 2)}
                            {p.source !== "data" && "*"}
                            {n ? <span className="ml-1 text-xs text-muted-foreground">({n})</span> : null}
                          </>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {canEdit && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addAthlete();
          }}
        >
          <Input
            className="w-full sm:w-64"
            placeholder="New athlete name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <select
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={newClass}
            onChange={(e) => setNewClass(e.target.value)}
            aria-label="Class"
          >
            {["Fr.", "So.", "Jr.", "Sr."].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <Button type="submit" variant="outline">
            <Plus /> Add athlete
          </Button>
        </form>
      )}
    </div>
  );
}
