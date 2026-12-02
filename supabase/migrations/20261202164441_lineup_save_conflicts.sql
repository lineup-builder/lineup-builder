-- Optimistic concurrency for lineup saves: the client sends the updated_at it
-- last saw; if another coach saved since, the save is refused ("lineup_conflict")
-- instead of silently overwriting their change. Returns the new updated_at.
drop function if exists public.replace_lineup_slots(uuid, jsonb);

create function public.replace_lineup_slots(
  p_lineup_id uuid,
  p_slots jsonb,
  p_expected_updated_at timestamptz default null
)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_team_id uuid;
  v_updated_at timestamptz;
begin
  -- Row lock serializes saves; viewers fail the UPDATE policy and see "not found".
  select team_id, updated_at into v_team_id, v_updated_at
  from public.lineups where id = p_lineup_id for update;
  if not found then
    raise exception 'Lineup not found or not editable';
  end if;
  if p_expected_updated_at is not null and v_updated_at <> p_expected_updated_at then
    raise exception 'lineup_conflict';
  end if;

  delete from public.lineup_slots where lineup_id = p_lineup_id;

  insert into public.lineup_slots (lineup_id, team_id, event, slot, athlete_id)
  select p_lineup_id, v_team_id, (s ->> 'event')::public.gym_event,
         (s ->> 'slot')::smallint, (s ->> 'athlete_id')::uuid
  from jsonb_array_elements(p_slots) as s;

  -- Bump updated_at: the new version, and one Realtime event for other coaches.
  update public.lineups set updated_at = now() where id = p_lineup_id
  returning updated_at into v_updated_at;
  return v_updated_at;
end;
$$;

revoke all on function public.replace_lineup_slots(uuid, jsonb, timestamptz) from public, anon;
grant execute on function public.replace_lineup_slots(uuid, jsonb, timestamptz) to authenticated;
