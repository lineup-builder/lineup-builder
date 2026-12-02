import { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";
import { useTeamStore } from "@/store/useTeamStore";
import { EVENT_NAMES, classLabel, fmtScore } from "@/lib/format";
import { ALTERNATE_SLOT, canAssign, COUNTING_SLOTS, type LineupRules, type LineupSlots } from "@/lib/lineup/rules";
import type { EventCode } from "@/lib/suggest/suggestLineup";
import type { LineupData } from "./useLineupData";

type SlotPickerProps = {
  target: { event: EventCode; slot: number } | null;
  slots: LineupSlots;
  rules: LineupRules;
  data: LineupData;
  onSelect: (athleteId: string | null) => void;
  onClose: () => void;
};

export function SlotPicker({ target, slots, rules, data, onSelect, onClose }: SlotPickerProps) {
  const stats = useTeamStore((s) => s.stats);
  const [query, setQuery] = useState("");

  const options = useMemo(() => {
    if (!target) return [];
    return data.activeAthletes
      .map((a) => ({
        athlete: a,
        projection: data.projection(a.id, target.event),
        stat: stats.get(a.id)?.[target.event],
        check: canAssign(slots, target.event, target.slot, a.id, rules),
      }))
      .filter((o) => o.athlete.name.toLowerCase().includes(query.trim().toLowerCase()))
      .sort((a, b) => (b.projection?.mean ?? -1) - (a.projection?.mean ?? -1) || a.athlete.name.localeCompare(b.athlete.name));
  }, [target, data, stats, slots, rules, query]);

  if (!target) return null;
  const current = slots[target.event][target.slot];
  const counting = target.slot < COUNTING_SLOTS;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          setQuery("");
          onClose();
        }
      }}
    >
      <DialogContent className="flex max-h-dvh flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {EVENT_NAMES[target.event]} · {counting ? `Up ${target.slot + 1}` : target.slot === ALTERNATE_SLOT ? "Alternate" : "Extra all-around"}
          </DialogTitle>
          <DialogDescription>
            Sorted by projected score. Projections come from weighted meet averages, or coach
            projections for athletes without meet scores.
          </DialogDescription>
        </DialogHeader>
        <Input placeholder="Search athletes" value={query} onChange={(e) => setQuery(e.target.value)} />
        <ul className="-mx-2 min-h-0 flex-1 overflow-y-auto">
          {options.map(({ athlete, projection, stat, check }) => (
            <li key={athlete.id}>
              <button
                type="button"
                disabled={!check.ok}
                onClick={() => {
                  setQuery("");
                  onSelect(athlete.id);
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-secondary disabled:opacity-50 disabled:hover:bg-transparent",
                  athlete.id === current && "bg-secondary"
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">
                    {athlete.name}{" "}
                    <span className="text-xs text-muted-foreground">{classLabel(athlete.grad_year)}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {!check.ok
                      ? check.reason
                      : stat
                        ? `${stat.routines} routines · best ${fmtScore(stat.best, 2)} · ${stat.consistency}% hit`
                        : projection
                          ? "Coach projection"
                          : "No scores or projection"}
                  </div>
                </div>
                {projection && projection.source !== "data" && (
                  <Badge variant="outline" className="text-xs">
                    {projection.source === "projection" ? "PROJ" : "BLEND"}
                  </Badge>
                )}
                <span className="w-14 text-right font-bold tabular-nums">
                  {projection ? fmtScore(projection.mean, 2) : "—"}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {current && (
          <Button variant="outline" onClick={() => onSelect(null)}>
            Clear this slot
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
