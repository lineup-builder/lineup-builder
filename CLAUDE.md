# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Lineup Builder is a gymnastics team lineup management application built with React 19, TypeScript, and Zustand for state management. The app allows coaches to:
- Manage a roster of athletes with event-specific metrics (D-Score, Consistency, Average Score)
- Build lineups by assigning athletes to 6 gymnastics events (FX, PH, SR, VT, PB, HB)
- Enforce the NCAA meet roster limit of 12 athletes across all event lineups
- Save and switch between multiple lineup configurations, shared with the team via Supabase
- Get lineup suggestions (expected-score or safest mode) from routine history and coach projections
- Review athlete stats/history and meet results

**Stack**: React 19 + TypeScript, Zustand, Supabase, Tailwind CSS 4, Radix UI + shadcn/ui, Vite, Vitest

**Package Manager**: pnpm (lockfile: `pnpm@10.15.1`)

## Common Commands

```bash
# Development
pnpm dev              # Start dev server on localhost:5173 with HMR

# Build & Quality
pnpm build            # TypeScript check (tsc -b) + Vite build
pnpm lint             # Run ESLint on all files
pnpm test             # Run unit tests (Vitest)
pnpm preview          # Preview production build
```

**Important**: The dev server is typically already running. Do NOT automatically restart or kill dev processes - Vite HMR handles updates. Only restart manually if explicitly requested.

## Architecture & State Management

All team data lives in Supabase (see the Supabase section). The client keeps two Zustand stores:

1. **`useTeam` (`src/hooks/useTeam.ts`)** - teams the user belongs to, the selected team
   (remembered in localStorage), the user's role and whether they are a platform admin.
   `canEdit` is true for owners/coaches; viewers get a read-only UI.
2. **`useTeamStore` (`src/store/useTeamStore.ts`)** - the selected team's athletes, current-season
   routines (with meet info), competitions, coach projections, per-athlete event stats and lineups.
   "Current season" = the season of the newest competition (so before a season's first meet it is
   still last season); older meets' routines are fetched on demand in the meet detail view.
   `TeamProvider` calls `loadTeam(teamId)` whenever the selected team changes. Lineup edits go
   through `setSlots`, which updates state immediately and saves to Supabase after a short
   debounce via the `replace_lineup_slots` RPC (one transaction; `saveState` drives the
   "Saving…/Saved" indicator). `TeamProvider` subscribes to Supabase Realtime on `lineups` and
   calls `refreshLineups()` when another coach saves; lineups with unsaved local edits are kept.
   Saves send the lineup's last-seen `updated_at`; if another coach saved since, the RPC refuses
   (`lineup_conflict`) and the client shows their version with a message. Failed saves stay
   "dirty" and retry with backoff; pending saves flush on tab hide/close. `App` resets both
   stores when the signed-in user changes.

### Domain logic (pure, unit-tested)

- `src/lib/lineup/rules.ts` - lineup shape (`LineupSlots`: per event, slots 0-3 counting, 4-5
  extra all-around (1 shown by default, "+" opens the 2nd), 6 alternate from the 12-athlete roster), `canAssign`, `validateLineup`, 12-athlete roster cap, DB row conversion.
- `src/lib/suggest/suggestLineup.ts` - suggestion engine: chooses <=12 athletes and the best 4
  per event (greedy build + swap local search, verified against brute force in tests), supports
  locks, unavailable athletes, expected vs safe mode, extra AA picks.
- `src/lib/suggest/candidates.ts` - turns athletes + stats + projections into engine candidates.
- `src/lib/utils/stats.ts` - per athlete/event averages (recency-weighted, practice weighted
  lower), average D, hit rate, spread.

### Views and routing

Hash routes (`src/hooks/useHashRoute.ts`): `#/lineup`, `#/athletes[/id]`, `#/meets[/id]`.
`AppShell` renders the top bar (team switcher, tabs on desktop) and a bottom tab bar on phones.
Lineup slots are filled by tapping a slot (works on touch devices); there is no drag-and-drop.

## File Structure & Organization

```
src/
├── components/
│   ├── ui/                 # shadcn/ui + Radix primitives
│   ├── layout/AppShell.tsx # Header, navigation
│   ├── auth/               # AuthProvider, LoginPage
│   ├── TeamProvider.tsx    # Loads selected team's data
│   ├── TeamSwitcher.tsx, PromptDialog.tsx, ThemeProvider.tsx, ThemeToggle.tsx
├── features/
│   ├── lineup/             # LineupView, EventCard, SlotPicker, SuggestPanel, RosterSummary, toolbar
│   ├── athletes/           # AthletesView (stats table), AthleteDetail, ProjectionInput
│   └── meets/              # MeetsView (list + meet detail)
├── hooks/                  # useAuth, useTeam, useHashRoute
├── lib/
│   ├── api/                # Supabase queries per table
│   ├── lineup/rules.ts     # Lineup rules (tested)
│   ├── suggest/            # Suggestion engine (tested)
│   ├── supabase/           # client + generated types
│   ├── utils/              # cn, stats
│   └── format.ts           # Event names, class labels, number/date formatting
└── store/useTeamStore.ts
```

**Import Path Aliases**:
- `@/` → `src/`
- `@/lib/*`, `@/components/*`, `@/features/*`, `@/hooks/*`, `@/store/*`, `@/types/*`

## Code Style & TypeScript

- **Strict TypeScript**: All `any` types must be justified. Use `satisfies` for type validation.
- **Type preference**: Use `type` over `interface` unless extending.
- **Functional components only**: No class components. Use PascalCase naming.
- **Component size**: Max ~300 lines. Extract complex logic to hooks/utils.
- **Naming conventions**:
  - Variables: `camelCase`
  - Constants: `UPPER_SNAKE_CASE`
  - Types: `PascalCase`
  - Components: `PascalCase.tsx`
  - Utils/Hooks: `camelCase.ts`

## Styling with Tailwind CSS 4

- **Utility-first**: Use Tailwind classes exclusively. No custom CSS unless unavoidable.
- **Dark mode**: Use `dark:` prefix; it follows the `.dark` class set by the theme toggle (`@custom-variant` in `src/index.css`).
- **Color system**: Single source of truth in `src/index.css` (neutrals + one sparing `brand` accent, light in `@theme`, dark in `.dark`)
  - **Semantic tokens only**: `bg-primary text-primary-foreground`, `bg-card`, `text-muted-foreground`, etc.; no raw palette colors, no `dark:` color overrides
  - **`accent` is a hover/selected surface**, not a highlight or text color
  - `src/theme.test.ts` checks every text/surface token pair for WCAG AA contrast in both modes
  - **See**: `docs/COLOR_SYSTEM.md`; typography, spacing, layout and component states: `docs/DESIGN.md`
- **Responsive**: Mobile-first with `md:`, `lg:` breakpoints.
- **Class merging**: Use `cn()` utility from `@/lib/utils/cn` for conditional classes.
- **Never inline arbitrary values**: Add custom values to the `@theme` block in `src/index.css` (Tailwind 4 has no config file here).
- **Never hardcode colors**: Always use semantic tokens.

## Performance Considerations

- Use `React.memo()` for components with stable props (e.g., AthleteCard).
- Use `useCallback` for event handlers to prevent unnecessary re-renders.
- Stable keys in lists (use athlete/event IDs, not indices).
- Zustand selector pattern for granular subscriptions when needed.
- Immutable patterns for lineup mutations avoid unintended side effects.

## Development Workflow Expectations

- **Dev server**: Assumed to be running already. Do NOT automatically restart.
- **No process management**: Do NOT kill, start, or manage processes.
- **Hot reload**: Vite HMR picks up changes automatically.
- **Manual restart only**: Only restart dev server if user explicitly requests it.
- **Port 5173**: If in use, assume dev server is running - do not interfere.

## Testing & Validation

When making changes:
- Run `pnpm test`; add tests for rules/engine changes (`*.test.ts` next to the module)
- Check the 12-athlete roster cap, duplicate prevention within an event, extra-AA limits
- Verify lineup edits persist (reload the page; data comes back from Supabase)
- Verify a viewer account sees a read-only board

## Git Conventions

Use conventional commits:
- `feat:` - New features
- `fix:` - Bug fixes
- `refactor:` - Code refactoring
- `docs:` - Documentation changes
- `chore:` - Maintenance tasks

Run `pnpm lint` before committing.

## Domain-Specific Rules (NCAA 2026-27 Rules Modification Document)

- **12-athlete meet roster**: max 12 student-athletes per competition across all events.
- **4-up, 4-count**: 4 athletes per event, all 4 scores count (slots 0-3).
- **Extra all-around athletes** (slots 4-5): an athlete on at least 3 events may compete
  outside the event lineup for an AA score; 1 extra per event in the regular season,
  2 at conference championships / Winter Cup qualifiers. These scores do not count.
- **Warm-up limit**: only 6 athletes per team may warm up on one apparatus at a time
  (this is *not* a lineup limit).
- **Routine score** = D score + E score (out of 10) - neutral deductions + NCAA stick
  bonus (0.1, stored per routine). Start value is posted as D + 10.
- **Event abbreviations**: FX (Floor Exercise), PH (Pommel Horse), SR (Still Rings), VT (Vault), PB (Parallel Bars), HB (Horizontal Bar).
- **Metrics**: D-Score (difficulty), Consistency (%), Average Score -- derived from
  routine history (`src/lib/utils/stats.ts`), not hand-entered.
- **Specialization**: Athletes have event-specific metrics stored in `athlete.events[eventAbbr]`.

## Common Pitfalls

1. **RLS**: every table is team-scoped; new tables need `team_id` + policies using the
   `private.my_*_team_ids()` helpers, or queries silently return nothing.
2. **Lineup saves**: change lineups through `useTeamStore.setSlots`, not by mutating state.
3. **Rules in one place**: use `src/lib/lineup/rules.ts` for constraints instead of ad hoc checks.
4. **Generated types**: after a migration, update `src/lib/supabase/types.ts`.

## Supabase

- Project schema lives in `supabase/migrations/` (apply in order). Tenancy: `teams` -> `team_members` (owner/coach/viewer) with
  RLS helpers in the unexposed `private` schema. Teams are identified by id only (names are not
  unique). Any signed-in user with a confirmed email can `create_team()` (any number: NCAA, club,
  sandbox) and becomes its owner, shown as "Admin" (a team may have several). Platform admins
  (`platform_admins`, the superuser) see and edit every team and are not team members. Owners invite staff on the Staff page
  (`#/staff`) via `team_invites`; invitees accept with `accept_invite()` (matched by confirmed email).
- Score data: `competitions` -> `routines` (D, E, judge deductions, ND, stick bonus,
  final score, status counted/aa_extra/exhibition/individual). `athlete_projections`
  holds coach-entered projected scores; `lineups` + `lineup_slots` hold saved lineups.
- Import scripts for Navy score sheets are in `scripts/import/` (`parse.py --format virtius|virtius-api|gymstats|gymstats-meets`; `virtius-api` reads the JSON behind a Virtius share link);
  parsed data in `data/navy/`. Pro Score is not supported yet (it puts the stick bonus inside D).
