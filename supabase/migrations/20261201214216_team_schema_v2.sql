-- Team schema v2
--
-- Replaces the hand-applied schema.sql (all tables were empty) with:
--   * multi-team tenancy: teams are created by platform admins, head coaches
--     (team owners) invite staff by email, roles = owner / coach / viewer
--   * competition + per-routine score tracking (D, E, judge deductions,
--     neutral deductions, NCAA stick bonus, final score)
--   * lineups keyed by event abbreviation with 4 counting slots + extra
--     all-around slots (NCAA 2025-26: 12-athlete roster, 4-up/4-count)
--
-- RLS helpers live in the unexposed `private` schema to avoid the
-- self-referencing team_members policy recursion in the old schema.

-------------------------------------------------------------------------------
-- 1. Drop the old (empty) schema
-------------------------------------------------------------------------------
drop table if exists
  public.lineup_slots,
  public.lineups,
  public.competitions,
  public.seasons,
  public.athlete_events,
  public.athletes,
  public.team_members,
  public.teams
  cascade;

drop function if exists public.add_user_as_team_owner() cascade;
drop function if exists public.ensure_single_active_season() cascade;
drop function if exists public.update_updated_at_column() cascade;

drop type if exists public.team_type;
drop type if exists public.team_member_role;
drop type if exists public.athlete_year;
drop type if exists public.event_abbr;

-------------------------------------------------------------------------------
-- 2. Types
-------------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.team_role as enum ('owner', 'coach', 'viewer');

-- Olympic order
create type public.gym_event as enum ('FX', 'PH', 'SR', 'VT', 'PB', 'HB');

create type public.meet_type as enum (
  'dual', 'tri', 'quad', 'invitational', 'conference', 'national',
  'individual', 'intrasquad', 'practice', 'other'
);

-- counted    = one of the 4 scores counting toward the team score
-- aa_extra   = all-around athlete competing outside the event lineup
-- exhibition = exhibition routine (e.g. senior night)
-- individual = non-team competition (Winter Cup, event finals, ...)
create type public.routine_status as enum (
  'counted', 'aa_extra', 'exhibition', 'individual'
);

-------------------------------------------------------------------------------
-- 3. Tables
-------------------------------------------------------------------------------
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  short_name text,
  -- NCAA stick bonus value; per-routine bonuses are stored on routines
  stick_bonus numeric(2, 1) not null default 0.1 check (stick_bonus >= 0),
  -- when true, coaches (not just owners) may invite staff
  coaches_can_invite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.team_role not null default 'coach',
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index team_members_user_id_idx on public.team_members (user_id);
create index team_members_invited_by_idx on public.team_members (invited_by);

create table public.team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  email text not null check (email = lower(email) and position('@' in email) > 1),
  role public.team_role not null default 'coach',
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null
);
create unique index team_invites_pending_uniq
  on public.team_invites (team_id, email) where accepted_at is null;
create index team_invites_email_pending_idx
  on public.team_invites (email) where accepted_at is null;
create index team_invites_invited_by_idx on public.team_invites (invited_by);
create index team_invites_accepted_by_idx on public.team_invites (accepted_by);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  -- competition year, e.g. 2026 for the Jan-Apr 2026 season
  year smallint not null check (year between 1950 and 2200),
  name text not null,
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  unique (team_id, year),
  unique (id, team_id)
);

create table public.athletes (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  grad_year smallint check (grad_year between 1950 and 2200),
  hometown text,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, name),
  unique (id, team_id)
);

create table public.competitions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  season_id uuid not null,
  name text not null,
  date date not null,
  location text,
  meet_type public.meet_type not null default 'dual',
  is_home boolean,
  opponents text[] not null default '{}',
  team_score numeric(6, 3),
  team_place smallint,
  -- where the data came from: 'virtius', 'gymstats', 'manual', 'csv', ...
  source text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, team_id),
  foreign key (season_id, team_id)
    references public.seasons (id, team_id) on delete cascade
);
create index competitions_team_date_idx on public.competitions (team_id, date);
create index competitions_season_idx on public.competitions (season_id, team_id);

create table public.routines (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  competition_id uuid not null,
  athlete_id uuid not null,
  event public.gym_event not null,
  lineup_position smallint check (lineup_position between 1 and 12),
  status public.routine_status,
  d_score numeric(3, 1) check (d_score between 0 and 9.9),
  e_score numeric(5, 3) check (e_score between 0 and 10),
  -- each judge's execution deduction, e.g. {1.6, 2.0}
  judge_deductions numeric(4, 2)[],
  neutral_deductions numeric(3, 1) not null default 0 check (neutral_deductions >= 0),
  stick_bonus numeric(2, 1) not null default 0 check (stick_bonus >= 0),
  final_score numeric(6, 3) not null check (final_score >= 0),
  fell boolean,
  event_place smallint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (competition_id, athlete_id, event),
  foreign key (competition_id, team_id)
    references public.competitions (id, team_id) on delete cascade,
  foreign key (athlete_id, team_id)
    references public.athletes (id, team_id) on delete cascade
);
create index routines_team_idx on public.routines (team_id);
create index routines_competition_idx on public.routines (competition_id, team_id);
create index routines_athlete_event_idx on public.routines (athlete_id, team_id, event);

create table public.lineups (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  season_id uuid,
  competition_id uuid,
  title text not null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, team_id),
  foreign key (season_id, team_id)
    references public.seasons (id, team_id) on delete set null (season_id),
  foreign key (competition_id, team_id)
    references public.competitions (id, team_id) on delete set null (competition_id)
);
create index lineups_team_idx on public.lineups (team_id, updated_at desc);
create index lineups_season_idx on public.lineups (season_id, team_id);
create index lineups_competition_idx on public.lineups (competition_id, team_id);
create index lineups_created_by_idx on public.lineups (created_by);

-- Empty slots have no row. Slots 0-3 are the counting lineup; 4-5 are extra
-- all-around athletes (1 allowed in the regular season, 2 at conference
-- championships / Winter Cup qualifiers -- enforced in the app).
create table public.lineup_slots (
  lineup_id uuid not null,
  team_id uuid not null references public.teams (id) on delete cascade,
  event public.gym_event not null,
  slot smallint not null check (slot between 0 and 5),
  athlete_id uuid not null,
  primary key (lineup_id, event, slot),
  unique (lineup_id, event, athlete_id),
  foreign key (lineup_id, team_id)
    references public.lineups (id, team_id) on delete cascade,
  foreign key (athlete_id, team_id)
    references public.athletes (id, team_id) on delete cascade
);
create index lineup_slots_team_idx on public.lineup_slots (team_id);
create index lineup_slots_athlete_idx on public.lineup_slots (athlete_id, team_id);

-------------------------------------------------------------------------------
-- 4. updated_at triggers
-------------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger teams_updated_at before update on public.teams
  for each row execute function private.set_updated_at();
create trigger athletes_updated_at before update on public.athletes
  for each row execute function private.set_updated_at();
create trigger competitions_updated_at before update on public.competitions
  for each row execute function private.set_updated_at();
create trigger routines_updated_at before update on public.routines
  for each row execute function private.set_updated_at();
create trigger lineups_updated_at before update on public.lineups
  for each row execute function private.set_updated_at();

-------------------------------------------------------------------------------
-- 5. RLS helper functions (private schema, not exposed via the Data API)
--    SECURITY DEFINER so they can read team_members without re-entering
--    its RLS policies (that recursion broke the old schema).
-------------------------------------------------------------------------------
create function private.is_platform_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins where user_id = (select auth.uid())
  );
$$;

-- Teams the current user can read
create function private.my_team_ids()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select team_id from public.team_members where user_id = (select auth.uid())
  union
  select id from public.teams where private.is_platform_admin();
$$;

-- Teams where the current user can edit data (owner/coach)
create function private.my_editable_team_ids()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select team_id from public.team_members
  where user_id = (select auth.uid()) and role in ('owner', 'coach')
  union
  select id from public.teams where private.is_platform_admin();
$$;

-- Teams the current user manages (owner)
create function private.my_managed_team_ids()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select team_id from public.team_members
  where user_id = (select auth.uid()) and role = 'owner'
  union
  select id from public.teams where private.is_platform_admin();
$$;

-- Teams where the current user may send invites
create function private.my_inviter_team_ids()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select tm.team_id
  from public.team_members tm
  join public.teams t on t.id = tm.team_id
  where tm.user_id = (select auth.uid())
    and (tm.role = 'owner' or (tm.role = 'coach' and t.coaches_can_invite))
  union
  select id from public.teams where private.is_platform_admin();
$$;

-- Confirmed email of the current user (from auth.users, not user metadata)
create function private.my_email()
returns text
language sql stable security definer
set search_path = ''
as $$
  select lower(email) from auth.users
  where id = (select auth.uid()) and email_confirmed_at is not null;
$$;

-- Accept a pending invite addressed to the current user's confirmed email
create function private.accept_invite(p_invite_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := private.my_email();
  v_invite public.team_invites;
begin
  if v_uid is null or v_email is null then
    raise exception 'You must be signed in with a confirmed email to accept an invite';
  end if;

  select * into v_invite
  from public.team_invites
  where id = p_invite_id
    and accepted_at is null
    and expires_at > now()
  for update;

  if not found or v_invite.email <> v_email then
    raise exception 'Invite not found or expired';
  end if;

  insert into public.team_members (team_id, user_id, role, invited_by)
  values (v_invite.team_id, v_uid, v_invite.role, v_invite.invited_by)
  on conflict (team_id, user_id) do nothing;

  update public.team_invites
  set accepted_at = now(), accepted_by = v_uid
  where id = p_invite_id;

  return v_invite.team_id;
end;
$$;

revoke all on all functions in schema private from public;
grant execute on function
  private.is_platform_admin(),
  private.my_team_ids(),
  private.my_editable_team_ids(),
  private.my_managed_team_ids(),
  private.my_inviter_team_ids(),
  private.my_email(),
  private.accept_invite(uuid)
to authenticated;

-- Public RPC wrapper (SECURITY INVOKER) so the client can call
-- supabase.rpc('accept_invite', { invite_id })
create function public.accept_invite(invite_id uuid)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.accept_invite(invite_id);
$$;
revoke all on function public.accept_invite(uuid) from public, anon;
grant execute on function public.accept_invite(uuid) to authenticated;

-------------------------------------------------------------------------------
-- 6. Row Level Security
-------------------------------------------------------------------------------
alter table public.platform_admins enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;
alter table public.seasons enable row level security;
alter table public.athletes enable row level security;
alter table public.competitions enable row level security;
alter table public.routines enable row level security;
alter table public.lineups enable row level security;
alter table public.lineup_slots enable row level security;

-- Nothing is readable without signing in
revoke all on
  public.platform_admins, public.teams, public.team_members,
  public.team_invites, public.seasons, public.athletes, public.competitions,
  public.routines, public.lineups, public.lineup_slots
from anon;

-- platform_admins: users can see whether they are an admin; writes via SQL only
create policy "Users can see their own admin row"
  on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()));

-- teams
create policy "Members can view their teams"
  on public.teams for select to authenticated
  using (id in (select private.my_team_ids()));
create policy "Platform admins can create teams"
  on public.teams for insert to authenticated
  with check ((select private.is_platform_admin()));
create policy "Owners can update their team"
  on public.teams for update to authenticated
  using (id in (select private.my_managed_team_ids()))
  with check (id in (select private.my_managed_team_ids()));
create policy "Platform admins can delete teams"
  on public.teams for delete to authenticated
  using ((select private.is_platform_admin()));

-- team_members
create policy "Members can view their team's members"
  on public.team_members for select to authenticated
  using (team_id in (select private.my_team_ids()));
create policy "Owners can add members"
  on public.team_members for insert to authenticated
  with check (team_id in (select private.my_managed_team_ids()));
create policy "Owners can change member roles"
  on public.team_members for update to authenticated
  using (team_id in (select private.my_managed_team_ids()))
  with check (team_id in (select private.my_managed_team_ids()));
create policy "Owners can remove members; members can leave"
  on public.team_members for delete to authenticated
  using (
    team_id in (select private.my_managed_team_ids())
    or user_id = (select auth.uid())
  );

-- team_invites
create policy "Inviters and invitees can view invites"
  on public.team_invites for select to authenticated
  using (
    team_id in (select private.my_inviter_team_ids())
    or email = (select private.my_email())
  );
create policy "Inviters can create invites"
  on public.team_invites for insert to authenticated
  with check (
    team_id in (select private.my_inviter_team_ids())
    and invited_by = (select auth.uid())
    -- only owners/admins may invite another owner
    and (role <> 'owner' or team_id in (select private.my_managed_team_ids()))
  );
create policy "Inviters can revoke invites"
  on public.team_invites for delete to authenticated
  using (team_id in (select private.my_inviter_team_ids()));

-- Team data tables: members read, owners/coaches write
do $$
declare
  t text;
begin
  foreach t in array array[
    'seasons', 'athletes', 'competitions', 'routines', 'lineups', 'lineup_slots'
  ]
  loop
    execute format(
      'create policy "Members can view %1$s" on public.%1$I
         for select to authenticated
         using (team_id in (select private.my_team_ids()))', t);
    execute format(
      'create policy "Coaches can add %1$s" on public.%1$I
         for insert to authenticated
         with check (team_id in (select private.my_editable_team_ids()))', t);
    execute format(
      'create policy "Coaches can update %1$s" on public.%1$I
         for update to authenticated
         using (team_id in (select private.my_editable_team_ids()))
         with check (team_id in (select private.my_editable_team_ids()))', t);
    execute format(
      'create policy "Coaches can delete %1$s" on public.%1$I
         for delete to authenticated
         using (team_id in (select private.my_editable_team_ids()))', t);
  end loop;
end;
$$;

-------------------------------------------------------------------------------
-- 7. Stats view (respects RLS of the querying user)
-------------------------------------------------------------------------------
create view public.athlete_event_stats
with (security_invoker = true)
as
select
  r.team_id,
  r.athlete_id,
  c.season_id,
  r.event,
  count(*)::int as routines,
  count(*) filter (where c.meet_type not in ('intrasquad', 'practice'))::int as meet_routines,
  round(avg(r.final_score), 3) as avg_score,
  round(avg(r.d_score), 2) as avg_d,
  round(avg(r.e_score), 3) as avg_e,
  max(r.final_score) as best_score,
  round(stddev_samp(r.final_score), 3) as score_stddev,
  count(*) filter (where r.fell)::int as falls,
  count(*) filter (where r.fell is not null)::int as fall_known,
  max(c.date) as last_competed
from public.routines r
join public.competitions c on c.id = r.competition_id and c.team_id = r.team_id
group by r.team_id, r.athlete_id, c.season_id, r.event;

revoke all on public.athlete_event_stats from anon;
grant select on public.athlete_event_stats to authenticated;
