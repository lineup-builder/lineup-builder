-- Coach-entered projected scores, used by lineup suggestions for athletes
-- with no (or little) competition data on an event, e.g. incoming freshmen.
create table public.athlete_projections (
  team_id uuid not null references public.teams (id) on delete cascade,
  athlete_id uuid not null,
  event public.gym_event not null,
  projected_score numeric(6, 3) not null check (projected_score between 0 and 20),
  note text,
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (athlete_id, event),
  foreign key (athlete_id, team_id)
    references public.athletes (id, team_id) on delete cascade
);
create index athlete_projections_team_idx on public.athlete_projections (team_id);
create index athlete_projections_updated_by_idx on public.athlete_projections (updated_by);

create trigger athlete_projections_updated_at before update on public.athlete_projections
  for each row execute function private.set_updated_at();

alter table public.athlete_projections enable row level security;
revoke all on public.athlete_projections from anon;

create policy "Members can view athlete_projections"
  on public.athlete_projections for select to authenticated
  using (team_id in (select private.my_team_ids()));
create policy "Coaches can add athlete_projections"
  on public.athlete_projections for insert to authenticated
  with check (team_id in (select private.my_editable_team_ids()));
create policy "Coaches can update athlete_projections"
  on public.athlete_projections for update to authenticated
  using (team_id in (select private.my_editable_team_ids()))
  with check (team_id in (select private.my_editable_team_ids()));
create policy "Coaches can delete athlete_projections"
  on public.athlete_projections for delete to authenticated
  using (team_id in (select private.my_editable_team_ids()));
