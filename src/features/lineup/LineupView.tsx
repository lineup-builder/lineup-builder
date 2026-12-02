import { useCallback, useMemo, useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useTeam } from "@/hooks/useTeam";
import { useActiveLineup, useTeamStore } from "@/store/useTeamStore";
import { fmtScore } from "@/lib/format";
import {
  assign,
  canAssign,
  DEFAULT_RULES,
  emptySlots,
  rosterAthletes,
  swapSlots,
  validateLineup,
  type LineupRules,
  type LineupSlots,
} from "@/lib/lineup/rules";
import { EVENTS, type EventCode } from "@/lib/suggest/suggestLineup";
import { EventCard } from "./EventCard";
import { LineupToolbar } from "./LineupToolbar";
import { RosterSummary } from "./RosterSummary";
import { SlotPicker } from "./SlotPicker";
import { SuggestPanel } from "./SuggestPanel";
import { projectedTotals, useLineupData } from "./useLineupData";

export function LineupView() {
  const lineup = useActiveLineup();
  const { canEdit } = useTeam();
  const data = useLineupData();
  const [championship, setChampionship] = useState(false);
  const [picking, setPicking] = useState<{ event: EventCode; slot: number } | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const rules: LineupRules = useMemo(
    () => ({ ...DEFAULT_RULES, extrasPerEvent: championship ? 2 : 1 }),
    [championship]
  );
  const slots = lineup?.slots ?? emptySlots();
  const totals = useMemo(() => projectedTotals(slots, data), [slots, data]);
  const issues = useMemo(() => validateLineup(slots, rules), [slots, rules]);

  const update = useCallback(
    (next: LineupSlots) => {
      if (lineup) useTeamStore.getState().setSlots(lineup.id, next);
    },
    [lineup]
  );
  const onPick = useCallback((event: EventCode, slot: number) => setPicking({ event, slot }), []);
  const onRemove = useCallback(
    (event: EventCode, slot: number) => update(assign(slots, event, slot, null)),
    [slots, update]
  );
  const onMove = useCallback(
    (event: EventCode, from: number, to: number) => update(swapSlots(slots, event, from, to)),
    [slots, update]
  );

  if (!lineup) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
          <h2 className="text-xl font-bold">No lineups yet</h2>
          <p className="max-w-md text-muted-foreground">
            Create a lineup and fill it by tapping slots, or let the suggester build one from this
            season's scores.
          </p>
          {canEdit && (
            <Button onClick={() => void useTeamStore.getState().createLineup("Lineup 1")}>
              <Plus /> Create lineup
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <LineupToolbar
        lineup={lineup}
        canEdit={canEdit}
        championship={championship}
        onChampionshipChange={setChampionship}
        onSuggest={() => setSuggestOpen(true)}
      />

      <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Projected team score</p>
          <p className="text-4xl font-bold tabular-nums">{fmtScore(totals.total, 2)}</p>
        </div>
        <p className="text-sm text-muted-foreground">
          {rosterAthletes(slots).size} / {rules.maxAthletes} athletes
          {totals.missing > 0 && ` · ${totals.missing} routine(s) without a projection`}
        </p>
        {notice && <p className="text-sm text-destructive">{notice}</p>}
      </div>

      {rosterAthletes(slots).size === 0 && canEdit && (
        <Button variant="outline" onClick={() => setSuggestOpen(true)}>
          <Sparkles /> Build this lineup with suggestions
        </Button>
      )}

      <div className="grid gap-4 lg:grid-cols-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:col-span-3 xl:grid-cols-3">
          {EVENTS.map((e) => (
            <EventCard
              key={e}
              event={e}
              slots={slots[e]}
              extrasPerEvent={rules.extrasPerEvent}
              total={totals.byEvent[e]}
              data={data}
              readOnly={!canEdit}
              onPick={onPick}
              onRemove={onRemove}
              onMove={onMove}
            />
          ))}
        </div>
        <div className="lg:sticky lg:top-20 lg:self-start">
          <RosterSummary slots={slots} rules={rules} issues={issues} data={data} />
        </div>
      </div>

      <SlotPicker
        target={picking}
        slots={slots}
        rules={rules}
        data={data}
        onClose={() => setPicking(null)}
        onSelect={(athleteId) => {
          if (!picking) return;
          if (athleteId) {
            const check = canAssign(slots, picking.event, picking.slot, athleteId, rules);
            if (!check.ok) {
              setNotice(check.reason);
              return;
            }
          }
          setNotice(null);
          update(assign(slots, picking.event, picking.slot, athleteId));
          setPicking(null);
        }}
      />

      <SuggestPanel
        open={suggestOpen}
        onOpenChange={setSuggestOpen}
        current={slots}
        currentTotal={totals.total}
        rules={rules}
        data={data}
        onApply={(next, asNew, mode) => {
          setSuggestOpen(false);
          if (asNew) {
            void useTeamStore
              .getState()
              .createLineup(`Suggested (${mode === "safe" ? "safe" : "expected"})`, next);
          } else {
            update(next);
          }
        }}
      />
    </div>
  );
}
