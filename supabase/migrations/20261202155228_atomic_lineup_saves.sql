-- Replace a lineup's slots in one transaction (a failed insert no longer leaves
-- the lineup empty) and serialize concurrent saves of the same lineup.
-- SECURITY INVOKER: RLS still decides who may change the lineup.
create function public.replace_lineup_slots(p_lineup_id uuid, p_slots jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_team_id uuid;
begin
  -- Row lock: a second save of the same lineup waits here instead of racing.
  -- Viewers fail the UPDATE policy, so they see "not found".
  select team_id into v_team_id from public.lineups where id = p_lineup_id for update;
  if not found then
    raise exception 'Lineup not found or not editable';
  end if;

  delete from public.lineup_slots where lineup_id = p_lineup_id;

  insert into public.lineup_slots (lineup_id, team_id, event, slot, athlete_id)
  select p_lineup_id, v_team_id, (s ->> 'event')::public.gym_event,
         (s ->> 'slot')::smallint, (s ->> 'athlete_id')::uuid
  from jsonb_array_elements(p_slots) as s;

  -- Bump updated_at so other coaches get one live-update event per save.
  update public.lineups set updated_at = now() where id = p_lineup_id;
end;
$$;

revoke all on function public.replace_lineup_slots(uuid, jsonb) from public, anon;
grant execute on function public.replace_lineup_slots(uuid, jsonb) to authenticated;

-- Live updates for lineups (insert/update respect RLS; deletes send only the id).
alter publication supabase_realtime add table public.lineups;
