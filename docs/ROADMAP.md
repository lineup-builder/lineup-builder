# Lineup Builder: Production Roadmap

## Context
Lineup Builder works end to end in development: lineup board with suggestions, realtime coach collaboration, athletes/stats, meets, staff and invites, self-service teams. It has never been used by a real coach. Goal: Navy's coaches rely on it starting at the **pre-squad meet (~mid-January 2027, date to confirm)**, then later open it to other teams. One Navy coach is the design partner and first tester.

How Navy uses it:
- Head coach and assistants plan lineups together, often in person; all have equal edit rights (existing Admin/Coach roles fit).
- Used on phones, tablets and computers equally. Connection at the gym is reliable, so online-only is fine.
- Preseason: no current-season meet results. Coaches use last season's results, coach-judged mock competitions, routines scored by visiting official judges, and the official pre-squad meet. Freshmen rely entirely on preseason scores.
- In season: lineups get changed all week. Saving named copies covers "version A vs B"; no history feature is needed.
- Staff only: athletes don't sign in.
- Printing is a must-have.

## Decisions made
| Topic | Decision |
|---|---|
| Last season vs this season | **Fixed cutoff.** Before the first regular-season meet, an athlete's preseason scores on an event **replace** their last-season scores on that event; with no preseason score, last season's meet scores are used. From the first regular-season meet on, only this season counts (practice still weighted lower, as today). |
| Who judged a practice routine | Record it (coach-judged / official judge), for reference only: **same weight**. |
| Print contents | Names in order per event (4 counting + extra AA + alternate), meet name and date, and **planned D / start value** per routine. No projected scores. |
| Planned D | **Always set by the coach** per athlete/event, never filled in from history. If it isn't set, the printout shows a blank and the board flags the missing planned D before printing. |
| Meet on a lineup | A simple **meet name + date field** on the lineup, not a season schedule. |
| Data load | I seed production with the existing scripts (2026 results, 2027 roster) before the coach starts testing. |
| Hosting | **Supabase free plan for now**, with stopgaps: a keep-alive ping and a scheduled database export. |
| Domain | Custom domain wanted (name to pick). Netlify site is already live. |
| Email | Not set up yet. Needed so invites arrive. |

## Stage 1A: before the coach starts testing (target: early January)
1. **Load Navy data into production** with `scripts/import/` (`build_navy_2026_seed.py`, `data/navy/*.json`), and invite the partner coach.
2. **Production basics**
   - SMTP provider in Supabase Auth (e.g. Resend), Site URL and redirect URLs for the production domain (see `docs/DEPLOYMENT.md`).
   - Custom domain on Netlify.
   - Error monitoring: Sentry free tier (my call), set up in `src/main.tsx`.
   - Free-plan stopgaps: a keep-alive ping (GitHub Actions cron hitting the API) and a weekly `pg_dump` export to private storage.
3. **Practice score entry.** Quickly log a routine (athlete, event, D, E, ND, stick bonus, judged by coach/official) under a practice or intrasquad meet.
   - Reuse `upsertRoutines` and `createCompetition` in `src/lib/api/`, the `meet_type` enum (`practice`, `intrasquad` exist), and `PRACTICE_TYPES` in `src/lib/utils/stats.ts`.
   - Needs a migration: `judged_by` on `routines` (team-scoped RLS already applies). Update `src/lib/supabase/types.ts`.
4. **Season carry-over (fixed cutoff).** *(in progress)*
   - The current season is the newest one a coach created (**New season** on the Meets tab), not the season of the newest meet.
   - Before the current season's first meet that isn't practice or intrasquad, an athlete/event with no score this season uses last season's meet scores (`routinesForStats` in `src/lib/utils/stats.ts`).
   - The Meets tab has a season selector.
5. **Print layout.** One page: team, meet name and date, 6 events with ordered athletes and planned D/start value. Built with Tailwind `print:` styles plus a Print button in the lineup toolbar.
   - Migration: `meet_name` and `meet_date` on `lineups`.
   - Planned D: a `planned_d` column on `athlete_projections`, edited next to the existing projection input (`src/features/athletes/ProjectionInput.tsx`).
6. **Phone, tablet and computer pass.** Check every view at all three sizes with Playwright screenshots, and fix layout issues.
7. **Roster management in the app.**
   - Already there: add an athlete with a class (Athletes tab), mark as former / active (athlete page).
   - To add: **remove an athlete** (`deleteAthlete` exists, no UI; confirm first: it also deletes their routines, projections and lineup spots; "Mark as former" keeps history), and edit name, class and hometown (`updateAthlete`).

## Stage 1B: before the first regular-season meet
8. **Import a meet by pasting a Virtius link** (e.g. `https://scores.virti.us/?s=<id>`).
   - The share page loads its data from `https://scores.virti.us/api/session/<id>` (public, no login).
   - Per routine, that data has: Virtius gymnast ID, name, team, event, lineup order, D (`start`), E (`e_score`), each judge's deduction, neutral deductions (`neutral`), stick bonus (`bonus`), final score and an exhibition flag. It covers both teams.
   - Flow: paste the link, fetch it in a Supabase Edge Function (the browser likely blocks calling it directly), match gymnasts to athletes, show a preview, then save with `upsertRoutines`.
   - Caveats: undocumented, so it can change without notice; fetch only meets a coach links (no crawling); ask Virtius for permission, especially before stage 2.
   - Fallback: PDF upload reusing `scripts/import/parse_virtius.py`, only if the link import breaks.
9. **Spreadsheet template + upload**, the backup for meets not on Virtius (or if the link import breaks) and bulk practice scores (CSV/XLSX → preview → `upsertRoutines`).
10. **Meet management:** create, edit and delete meets and their routines (`createCompetition`, `updateCompetition`, `deleteRoutine` exist, no UI).
11. **End-to-end tests** of the critical flows: sign in, build a lineup, save, print, enter a practice score, import a Virtius link.

## Stage 2: other teams sign up (later)
- Onboarding a new team without help: roster import, first season setup.
- All teams' scores: ask Road to Nationals for permission or a feed (no public API; `robots.txt` asks for a 30s crawl delay). Then opponent scouting and rankings.
- **Team themes:** each team picks a preset accent (navy, maroon, green, …) with light and dark values,
  stored on `teams` and applied by overriding `--color-brand`, `--color-brand-foreground` and `--color-ring`
  on the app wrapper. Presets only, so `src/theme.test.ts` can contrast-check every theme. Navy's blue is the
  default accent today. See `docs/DESIGN.md`.
- Supabase paid plan (no pausing, backups), and possibly billing.
- Pro Score parser (needs a sample sheet).
- Maybe read-only athlete access.

## Open questions
- **Data rules:** does Navy athletics / USNA restrict storing student-athlete data in an outside service (FERPA, IT approval, personal accounts)? *The user is asking the coach. This can block launch.*
- Exact pre-squad date.
- Custom domain name.
- Who pays for a Supabase upgrade, if needed later.

## Verification
- Every feature: `pnpm test` (unit tests for the stats cutoff rule and the Virtius import mapping), `pnpm lint`, `pnpm build`, and CI on the PR.
- UI work: Playwright screenshots at phone, tablet and desktop widths in light and dark mode.
- Print: print preview to PDF via Playwright, then check it fits on one page.
- Before handing to the coach: sign in on production with an invited coach account on a real phone, build and print a lineup, enter a practice score, reload, and confirm the data is still there.

_Last updated 2026-12-03. Update this file as decisions change or items ship._
