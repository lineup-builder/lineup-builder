import { memo, useState } from "react";
import { ArrowDown, ArrowUp, Minus, Plus, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";
import { EVENT_NAMES, fmtScore, lastName } from "@/lib/format";
import { ALTERNATE_SLOT, COUNTING_SLOTS, isExtraSlot } from "@/lib/lineup/rules";
import type { EventCode } from "@/lib/suggest/suggestLineup";
import type { LineupData } from "./useLineupData";

type EventCardProps = {
  event: EventCode;
  slots: (string | null)[];
  extrasPerEvent: number;
  total: number;
  data: LineupData;
  readOnly: boolean;
  onPick: (event: EventCode, slot: number) => void;
  onRemove: (event: EventCode, slot: number) => void;
  onMove: (event: EventCode, from: number, to: number) => void;
};

export const EventCard = memo(function EventCard({
  event,
  slots,
  extrasPerEvent,
  total,
  data,
  readOnly,
  onPick,
  onRemove,
  onMove,
}: EventCardProps) {
  const [extrasShown, setExtrasShown] = useState(1);
  const renderSlot = (slot: number) => {
    const athleteId = slots[slot];
    const athlete = athleteId ? data.athletesById.get(athleteId) : undefined;
    const projection = athleteId ? data.projection(athleteId, event) : null;
    const counting = slot < COUNTING_SLOTS;
    const label = counting ? slot + 1 : slot === ALTERNATE_SLOT ? "ALT" : "AA";

    if (!athleteId) {
      return (
        <button
          key={slot}
          type="button"
          disabled={readOnly}
          onClick={() => onPick(event, slot)}
          className="flex h-11 w-full items-center gap-2 rounded-md border border-dashed border-border px-3 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-foreground disabled:pointer-events-none"
        >
          <span className="w-6 text-xs">{label}</span>
          <Plus className="size-4" />
          {counting ? "Add athlete" : slot === ALTERNATE_SLOT ? "Add alternate" : "Add extra all-around"}
        </button>
      );
    }

    return (
      <div
        key={slot}
        className={cn(
          "flex h-11 items-center gap-2 rounded-md px-2 text-sm",
          counting ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
        )}
      >
        <span className="w-6 text-xs opacity-70">{label}</span>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => onPick(event, slot)}
          className="min-w-0 flex-1 truncate text-left font-semibold"
          title={athlete?.name}
        >
          {athlete ? lastName(athlete.name) : "Unknown athlete"}
        </button>
        {projection?.source !== "data" && projection && (
          <Badge variant="outline" className="border-current px-1 text-xs text-current">
            {projection.source === "projection" ? "PROJ" : "BLEND"}
          </Badge>
        )}
        <span className="tabular-nums font-bold">{projection ? fmtScore(projection.mean, 2) : "—"}</span>
        {!readOnly && counting && (
          <div className="hidden sm:flex">
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-current hover:bg-primary-foreground/15 hover:text-current"
              disabled={slot === 0}
              onClick={() => onMove(event, slot, slot - 1)}
              aria-label="Move up"
            >
              <ArrowUp className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-current hover:bg-primary-foreground/15 hover:text-current"
              disabled={slot === COUNTING_SLOTS - 1}
              onClick={() => onMove(event, slot, slot + 1)}
              aria-label="Move down"
            >
              <ArrowDown className="size-3.5" />
            </Button>
          </div>
        )}
        {!readOnly && (
          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-current hover:bg-primary-foreground/15 hover:text-current"
            onClick={() => onRemove(event, slot)}
            aria-label={`Remove ${athlete?.name ?? "athlete"}`}
          >
            <X className="size-3.5" />
          </Button>
        )}
      </div>
    );
  };

  // One extra AA slot by default; "+" opens more up to the limit, "−" hides an empty one.
  // Filled slots always show (clear the athlete first to hide the slot).
  const extraSlots = slots
    .map((_, i) => i)
    .filter((i) => isExtraSlot(i) && (i - COUNTING_SLOTS < extrasShown || slots[i] !== null));
  const canAddExtra = !readOnly && extraSlots.length < extrasPerEvent;
  const lastExtra = extraSlots.at(-1);
  const canRemoveExtra = !readOnly && lastExtra !== undefined && slots[lastExtra] === null;

  return (
    <Card className="gap-0 py-0">
      <CardContent className="p-3">
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="font-bold">
            <span className="text-primary dark:text-accent">{event}</span>{" "}
            <span className="text-sm font-medium text-muted-foreground">{EVENT_NAMES[event]}</span>
          </h3>
          <span className="tabular-nums text-lg font-bold">{fmtScore(total, 2)}</span>
        </div>
        <div className="grid gap-1.5">
          {[0, 1, 2, 3].map(renderSlot)}
          {(extraSlots.length > 0 || !readOnly) && (
            <>
              <div className="flex items-center justify-between pt-1">
                <p className="text-xs font-medium text-muted-foreground">Extra all-around (not counted)</p>
                <div className="flex">
                {canRemoveExtra && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-6"
                    onClick={() => setExtrasShown(extraSlots.length - 1)}
                    aria-label={`Remove an extra all-around slot on ${event}`}
                    title="Remove this extra all-around slot"
                  >
                    <Minus className="size-3.5" />
                  </Button>
                )}
                {canAddExtra && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-6"
                    onClick={() => setExtrasShown(extraSlots.length + 1)}
                    aria-label={`Add another extra all-around slot on ${event}`}
                    title="Add another extra all-around slot (2 allowed at conference champs / Winter Cup qualifiers)"
                  >
                    <Plus className="size-3.5" />
                  </Button>
                )}
                </div>
              </div>
              {extraSlots.map(renderSlot)}
            </>
          )}
          <p className="pt-1 text-xs font-medium text-muted-foreground">Alternate (uses a roster spot)</p>
          {renderSlot(ALTERNATE_SLOT)}
        </div>
      </CardContent>
    </Card>
  );
});
