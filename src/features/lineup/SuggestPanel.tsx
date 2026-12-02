import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils/cn";
import { fmtScore, lastName } from "@/lib/format";
import { COUNTING_SLOTS, type LineupRules, type LineupSlots } from "@/lib/lineup/rules";
import { suggestionToSlots } from "@/lib/suggest/toSlots";
import { EVENTS, suggestLineup, type SuggestMode } from "@/lib/suggest/suggestLineup";
import type { LineupData } from "./useLineupData";

type SuggestPanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: LineupSlots;
  currentTotal: number;
  rules: LineupRules;
  data: LineupData;
  onApply: (slots: LineupSlots, asNew: boolean, mode: SuggestMode) => void;
};

export function SuggestPanel({ open, onOpenChange, current, currentTotal, rules, data, onApply }: SuggestPanelProps) {
  const [mode, setMode] = useState<SuggestMode>("expected");
  const [keepCurrent, setKeepCurrent] = useState(false);
  const [unavailable, setUnavailable] = useState<Set<string>>(new Set());

  const suggestion = useMemo(() => {
    if (!open) return null;
    const lockedSlots = keepCurrent
      ? EVENTS.flatMap((event) =>
          current[event]
            .slice(0, COUNTING_SLOTS)
            .filter((id): id is string => id !== null)
            .map((athleteId) => ({ athleteId, event }))
        )
      : [];
    return suggestLineup(data.candidates, {
      mode,
      maxAthletes: rules.maxAthletes,
      // ponytail: suggest the regular-season 1 extra per event; coaches add a 2nd by hand.
      extrasPerEvent: 1,
      excludedAthletes: [...unavailable],
      lockedSlots,
    });
  }, [open, mode, keepCurrent, unavailable, current, rules, data.candidates]);

  const toggleUnavailable = (id: string) => {
    const next = new Set(unavailable);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setUnavailable(next);
  };

  const name = (id: string) => lastName(data.athletesById.get(id)?.name ?? "?");
  const delta = suggestion ? suggestion.projectedTotal - currentTotal : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-dvh flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-accent" /> Suggested lineup
          </DialogTitle>
          <DialogDescription>
            Picks up to {rules.maxAthletes} athletes and the best 4 per event from weighted meet
            averages (recent meets count more, practice less) and coach projections.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-md bg-secondary p-1" role="radiogroup" aria-label="Mode">
              {(["expected", "safe"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => setMode(m)}
                  className={cn(
                    "rounded px-3 py-1.5 text-sm font-medium",
                    mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                  )}
                >
                  {m === "expected" ? "Highest expected score" : "Safest (consistency)"}
                </button>
              ))}
            </div>
            <Label className="flex items-center gap-2 text-sm font-normal">
              <Checkbox checked={keepCurrent} onCheckedChange={(v) => setKeepCurrent(v === true)} />
              Keep athletes already in the lineup
            </Label>
          </div>

          <details className="rounded-md border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">
              Unavailable athletes {unavailable.size > 0 && `(${unavailable.size})`}
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {data.activeAthletes.map((a) => (
                <Label key={a.id} className="flex items-center gap-2 text-sm font-normal">
                  <Checkbox checked={unavailable.has(a.id)} onCheckedChange={() => toggleUnavailable(a.id)} />
                  {a.name}
                </Label>
              ))}
            </div>
          </details>

          {suggestion && (
            <>
              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
                <p className="text-3xl font-bold tabular-nums">{fmtScore(suggestion.projectedTotal, 2)}</p>
                <p className="text-sm text-muted-foreground">
                  {suggestion.athletes.length} athletes ·{" "}
                  <span className={cn(delta >= 0 ? "text-primary dark:text-accent" : "text-destructive")}>
                    {delta >= 0 ? "+" : ""}
                    {fmtScore(delta, 2)}
                  </span>{" "}
                  vs current lineup
                </p>
              </div>
              {suggestion.warnings.map((w) => (
                <p key={w} className="text-sm text-destructive">
                  {w}
                </p>
              ))}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {EVENTS.map((e) => (
                  <div key={e} className="rounded-md border border-border p-3 text-sm">
                    <div className="mb-1 flex justify-between font-semibold">
                      <span>{e}</span>
                      <span className="tabular-nums">{fmtScore(suggestion.eventTotals[e], 2)}</span>
                    </div>
                    <ol className="space-y-0.5">
                      {suggestion.lineup[e].map((c) => (
                        <li key={c.athleteId} className="flex justify-between gap-2">
                          <span className="truncate">
                            {name(c.athleteId)}
                            {c.source !== "data" && <span className="text-xs text-muted-foreground"> (proj)</span>}
                          </span>
                          <span className="tabular-nums">{fmtScore(c.mean, 2)}</span>
                        </li>
                      ))}
                    </ol>
                    {suggestion.extras[e].length > 0 && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        AA: {suggestion.extras[e].map((c) => name(c.athleteId)).join(", ")}
                      </p>
                    )}
                    {suggestion.alternates[e][0] && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Next up: {name(suggestion.alternates[e][0].athleteId)}{" "}
                        {fmtScore(suggestion.alternates[e][0].mean, 2)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={!suggestion} onClick={() => suggestion && onApply(suggestionToSlots(suggestion), true, mode)}>
            Save as new lineup
          </Button>
          <Button disabled={!suggestion} onClick={() => suggestion && onApply(suggestionToSlots(suggestion), false, mode)}>
            Apply to this lineup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
