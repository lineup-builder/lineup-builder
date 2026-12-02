import { AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";
import { lastName } from "@/lib/format";
import { ALTERNATE_SLOT, COUNTING_SLOTS, rosterAthletes, type LineupIssue, type LineupRules, type LineupSlots } from "@/lib/lineup/rules";
import { EVENTS, type EventCode } from "@/lib/suggest/suggestLineup";
import type { LineupData } from "./useLineupData";

type RosterSummaryProps = {
  slots: LineupSlots;
  rules: LineupRules;
  issues: LineupIssue[];
  data: LineupData;
};

export function RosterSummary({ slots, rules, issues, data }: RosterSummaryProps) {
  const roster = [...rosterAthletes(slots)];
  const rows = roster
    .map((id) => {
      const counting: EventCode[] = [];
      const extra: EventCode[] = [];
      const alternate: EventCode[] = [];
      for (const e of EVENTS) {
        const i = slots[e].indexOf(id);
        if (i === -1) continue;
        (i < COUNTING_SLOTS ? counting : i === ALTERNATE_SLOT ? alternate : extra).push(e);
      }
      return { id, name: data.athletesById.get(id)?.name ?? "Unknown", counting, extra, alternate };
    })
    .sort((a, b) => b.counting.length + b.extra.length - (a.counting.length + a.extra.length) || a.name.localeCompare(b.name));

  const full = roster.length >= rules.maxAthletes;

  return (
    <Card className="gap-0 py-0">
      <CardContent className="p-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-bold">Meet roster</h3>
          <Badge variant={roster.length > rules.maxAthletes ? "destructive" : full ? "default" : "secondary"}>
            {roster.length} / {rules.maxAthletes}
          </Badge>
        </div>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No athletes yet. Tap a slot or use Suggest.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate" title={r.name}>
                  {lastName(r.name)}
                </span>
                {r.counting.length + r.extra.length === 6 && <Badge className="bg-accent text-accent-foreground">AA</Badge>}
                <span className="flex gap-0.5">
                  {EVENTS.map((e) => (
                    <span
                      key={e}
                      title={r.alternate.includes(e) ? `${e} (alternate)` : e}
                      className={cn(
                        "w-6 rounded text-center text-xs",
                        r.counting.includes(e)
                          ? "bg-primary text-primary-foreground"
                          : r.extra.includes(e)
                            ? "bg-secondary text-secondary-foreground"
                            : r.alternate.includes(e)
                              ? "border border-dashed border-primary text-foreground"
                              : "text-muted-foreground/40"
                      )}
                    >
                      {e}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
        {issues.length > 0 && (
          <ul className="mt-3 space-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
            {issues.map((i, n) => (
              <li key={n} className="flex gap-1.5">
                <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                {i.event && <strong>{i.event}:</strong>} {i.message}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
