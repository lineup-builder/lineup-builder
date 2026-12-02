import { EVENTS, type EventCode } from "@/lib/suggest/suggestLineup";

/** Slots 0-3 count toward the team score; 4-5 are extra all-around routines;
 * 6 is the event's alternate (a backup from the 12-athlete meet roster, e.g. an injury sub). */
export const COUNTING_SLOTS = 4;
export const ALTERNATE_SLOT = 6;
export const TOTAL_SLOTS = 7;
export const MAX_ATHLETES = 12;
export const MIN_EVENTS_FOR_EXTRA = 3;

export type LineupSlots = Record<EventCode, (string | null)[]>;

export type LineupRules = {
  maxAthletes: number;
  /** Max extra all-around routines per event. The NCAA allows 1 in the regular season and 2 at
   * conference championships / Winter Cup qualifiers; the board allows 2 and leaves the call to the coach. */
  extrasPerEvent: number;
};

export const DEFAULT_RULES: LineupRules = { maxAthletes: MAX_ATHLETES, extrasPerEvent: ALTERNATE_SLOT - COUNTING_SLOTS };

export function emptySlots(): LineupSlots {
  return Object.fromEntries(
    EVENTS.map((e) => [e, Array<string | null>(TOTAL_SLOTS).fill(null)])
  ) as LineupSlots;
}

export function isCountingSlot(slot: number): boolean {
  return slot < COUNTING_SLOTS;
}

export function isExtraSlot(slot: number): boolean {
  return slot >= COUNTING_SLOTS && slot < ALTERNATE_SLOT;
}

/** Extra all-around athletes on an event (slots 4-5, empty ones as null). */
export function extraSlots(slots: LineupSlots, event: EventCode): (string | null)[] {
  return slots[event].slice(COUNTING_SLOTS, ALTERNATE_SLOT);
}

/** Every athlete anywhere in the lineup (counting, extra or alternate) uses a roster spot. */
export function rosterAthletes(slots: LineupSlots): Set<string> {
  const ids = new Set<string>();
  for (const e of EVENTS) for (const id of slots[e]) if (id) ids.add(id);
  return ids;
}

/** Events where the athlete is in a counting slot. */
export function countingEvents(slots: LineupSlots, athleteId: string): EventCode[] {
  return EVENTS.filter((e) => slots[e].slice(0, COUNTING_SLOTS).includes(athleteId));
}

export type AssignCheck = { ok: true } | { ok: false; reason: string };

export function canAssign(
  slots: LineupSlots,
  event: EventCode,
  slot: number,
  athleteId: string,
  rules: LineupRules = DEFAULT_RULES
): AssignCheck {
  const current = slots[event][slot];
  if (current === athleteId) return { ok: true };
  if (slots[event].some((id, i) => id === athleteId && i !== slot)) {
    return { ok: false, reason: "Already in this event" };
  }
  if (isExtraSlot(slot) && slot - COUNTING_SLOTS >= rules.extrasPerEvent) {
    return { ok: false, reason: `Only ${rules.extrasPerEvent} extra all-around per event` };
  }
  const roster = rosterAthletes(slots);
  // Replacing an athlete who appears only here frees their roster spot.
  const freesSpot =
    current !== null && EVENTS.every((e) => slots[e].every((id, i) => id !== current || (e === event && i === slot)));
  const size = roster.size - (freesSpot ? 1 : 0);
  if (!roster.has(athleteId) && size >= rules.maxAthletes) {
    return { ok: false, reason: `Meet roster is full (${rules.maxAthletes} athletes)` };
  }
  return { ok: true };
}

export function assign(
  slots: LineupSlots,
  event: EventCode,
  slot: number,
  athleteId: string | null
): LineupSlots {
  const next = { ...slots, [event]: [...slots[event]] };
  next[event][slot] = athleteId;
  return next;
}

/** Swap two slots within an event (used for reordering competition order). */
export function swapSlots(slots: LineupSlots, event: EventCode, a: number, b: number): LineupSlots {
  const next = { ...slots, [event]: [...slots[event]] };
  [next[event][a], next[event][b]] = [next[event][b], next[event][a]];
  return next;
}

export type LineupIssue = { event?: EventCode; message: string };

export function validateLineup(slots: LineupSlots, rules: LineupRules = DEFAULT_RULES): LineupIssue[] {
  const issues: LineupIssue[] = [];
  const roster = rosterAthletes(slots);
  if (roster.size > rules.maxAthletes) {
    issues.push({ message: `${roster.size} athletes in the lineup; the limit is ${rules.maxAthletes}.` });
  }
  for (const e of EVENTS) {
    const ids = slots[e].filter((id): id is string => id !== null);
    if (new Set(ids).size !== ids.length) issues.push({ event: e, message: "Same athlete twice." });
    const counting = slots[e].slice(0, COUNTING_SLOTS).filter(Boolean).length;
    if (counting < COUNTING_SLOTS) {
      issues.push({ event: e, message: `${counting} of ${COUNTING_SLOTS} counting routines filled.` });
    }
    extraSlots(slots, e).forEach((id, i) => {
      if (!id) return;
      if (i >= rules.extrasPerEvent) {
        issues.push({ event: e, message: `Only ${rules.extrasPerEvent} extra all-around allowed.` });
      }
      if (countingEvents(slots, id).length < MIN_EVENTS_FOR_EXTRA) {
        issues.push({
          event: e,
          message: `Extra all-around must count on at least ${MIN_EVENTS_FOR_EXTRA} events.`,
        });
      }
    });
  }
  return issues;
}

/** Convert between the UI shape and lineup_slots rows. */
export function slotsToRows(slots: LineupSlots) {
  return EVENTS.flatMap((event) =>
    slots[event].flatMap((athlete_id, slot) => (athlete_id ? [{ event, slot, athlete_id }] : []))
  );
}

export function rowsToSlots(rows: { event: EventCode; slot: number; athlete_id: string }[]): LineupSlots {
  const slots = emptySlots();
  for (const r of rows) if (r.slot < TOTAL_SLOTS) slots[r.event][r.slot] = r.athlete_id;
  return slots;
}
