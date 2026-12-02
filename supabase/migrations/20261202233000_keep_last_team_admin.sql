-- Every team keeps at least one owner ("Admin" in the UI). Blocks demoting,
-- removing or moving the last owner, however it is attempted. Deleting the
-- team itself, or the user's auth account, still cascades normally.
create function private.keep_last_team_owner()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.role <> 'owner'
     or (tg_op = 'UPDATE' and new.role = 'owner' and new.team_id = old.team_id) then
    return coalesce(new, old);
  end if;
  -- Cascades from deleting the team or the user account are allowed.
  if not exists (select 1 from public.teams where id = old.team_id)
     or not exists (select 1 from auth.users where id = old.user_id) then
    return coalesce(new, old);
  end if;
  -- Serialize per team so two admins can't demote each other at the same time.
  perform 1 from public.teams where id = old.team_id for update;
  if not exists (
    select 1 from public.team_members
    where team_id = old.team_id and role = 'owner' and user_id <> old.user_id
  ) then
    raise exception 'A team needs at least one admin. Make someone else an admin first.';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger keep_last_team_owner
  before update or delete on public.team_members
  for each row execute function private.keep_last_team_owner();
