-- Slot 6 is the event's alternate: a backup from the 12-athlete meet roster
-- (NCAA: injury substitutes must come from the 12). Slots 0-3 count, 4-5 are
-- extra all-around athletes.
alter table public.lineup_slots drop constraint lineup_slots_slot_check;
alter table public.lineup_slots add constraint lineup_slots_slot_check check (slot between 0 and 6);
