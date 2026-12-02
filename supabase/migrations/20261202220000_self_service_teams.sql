-- Self-service teams: any signed-in user with a confirmed email may create teams
-- (NCAA team, club, sandbox, ...) and becomes owner ("Admin" in the UI) of each.
-- Platform admins are NOT added as members (they already see every team).
-- Also lets owners/inviters list their staff with emails.

-- Team names are labels, not identifiers: different coaches may each have a
-- "Sandbox". Everything references teams by id.
alter table public.teams drop constraint teams_name_key;

create function private.create_team(p_name text, p_short_name text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_admin boolean := private.is_platform_admin();
  v_team_id uuid;
begin
  if v_uid is null or private.my_email() is null then
    raise exception 'You must be signed in with a confirmed email to create a team';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Team name is required';
  end if;
  insert into public.teams (name, short_name)
  values (trim(p_name), nullif(trim(p_short_name), ''))
  returning id into v_team_id;

  if not v_is_admin then
    insert into public.team_members (team_id, user_id, role)
    values (v_team_id, v_uid, 'owner');
  end if;
  return v_team_id;
end;
$$;

-- Staff of a team with their emails, for owners and allowed inviters only
-- (auth.users is not readable from the client).
create function private.team_staff(p_team_id uuid)
returns table (user_id uuid, email text, role public.team_role, created_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, m.role, m.created_at
  from public.team_members m
  join auth.users u on u.id = m.user_id
  where m.team_id = p_team_id
    and p_team_id in (select private.my_inviter_team_ids())
  order by m.role, u.email;
$$;

revoke all on function private.create_team(text, text), private.team_staff(uuid) from public;
grant execute on function private.create_team(text, text), private.team_staff(uuid) to authenticated;

create function public.create_team(name text, short_name text default null)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.create_team(name, short_name);
$$;

create function public.team_staff(team_id uuid)
returns table (user_id uuid, email text, role public.team_role, created_at timestamptz)
language sql stable
security invoker
set search_path = ''
as $$
  select * from private.team_staff(team_id);
$$;

revoke all on function public.create_team(text, text), public.team_staff(uuid) from public, anon;
grant execute on function public.create_team(text, text), public.team_staff(uuid) to authenticated;
