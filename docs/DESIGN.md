# Design Overview: Refined Neutral

Direction chosen 2026-12-03. Keep the current neutral system, make it sharper and more
"scores first", and let the team's color be the single accent. Colors and their rules stay in
[COLOR_SYSTEM.md](COLOR_SYSTEM.md); this file covers everything else.

## Principles

1. **Numbers are the content.** Scores, totals and hit rates are the largest, boldest things on
   screen. Names come second, labels third.
2. **One accent, and it belongs to the team.** `brand` is Navy blue for now. Use it for identity and "this counts" (logo, event codes, the counting stripe, focus)
   and nowhere else. Everything else is grayscale.
3. **Quiet chrome.** Borders and surfaces separate things; they should not draw the eye. No
   shadows beyond the card default, no gradients.
4. **Phone at the meet, laptop in the office.** Every flow works one-handed on a phone; the desktop
   layout adds density, not features.

## Typography

| Role | Style |
|------|-------|
| Team total / page hero number | `text-3xl`–`text-4xl font-bold tabular-nums` |
| Event total | `text-lg font-bold tabular-nums` |
| Routine score | `text-sm font-bold tabular-nums` |
| Athlete name | `text-sm font-semibold` (last name in tight spaces, full name in `title`) |
| Section / card title | `font-bold`, event code in `text-brand` + name in `text-muted-foreground` |
| Labels, helper text | `text-xs font-medium text-muted-foreground` |

- System font stack (Tailwind default). No web font: fast on gym Wi-Fi, native on phones.
- **Every number uses `tabular-nums`** so columns line up. Scores: 3 decimals for routines in
  meet results, 2 for projections and totals (`fmtScore`).
- Event codes (FX, PH, SR, VT, PB, HB) are the shorthand everywhere; full names are secondary.

## Spacing and density

- Base unit 4px (Tailwind scale). Cards: `p-3`; gaps inside cards `gap-1.5`; between cards `gap-3`
  (`gap-4` on `lg`).
- Rows and tap targets are **at least 44px tall** (`h-11`) on touch. Icon buttons inside a row may
  be `size-7`, but the row itself stays tappable.
- Radius: `--radius` (0.5rem) for cards and inputs, `rounded-md` for rows and chips.

## Layout

- Max width `max-w-7xl`, `px-4`. Sticky top bar (`h-14`) with team switcher; tabs in the bar on
  `md+`, bottom tab bar on phones.
- **Lineup:** 1 column on phones, 2 on `md`, 3 on `lg` (6 events = 2 even rows). The team total
  and roster count (x/12) sit in the toolbar above the board, always visible.
- **Athletes:** score table with a sticky name column; on phones the scores scroll sideways.
- **Meets:** list rows with name + team score; date, type and result move under the name on phones.

## Components and states

- **Lineup slot**
  - Counting (1-4): `bg-secondary` + 4px `brand` stripe on the left.
  - Extra AA / alternate: `bg-muted`, no stripe, labelled `AA` / `ALT`.
  - Empty: dashed border, `text-muted-foreground`, "+ Add …"; hover turns the border `primary`.
- **Data source chips** (`PROJ`, `BLEND`): outline badge in `currentColor`, small; real data shows
  no chip (the default needs no label).
- **Buttons:** `primary` for the one main action per view (e.g. Suggest), `outline`/`ghost` for the
  rest. Destructive actions use `destructive` and confirm in a dialog.
- **Status:** Saving…/Saved text is `text-muted-foreground`; errors use `destructive` text plus an
  icon, never color alone.
- **Read-only (viewer):** same layout, edit controls hidden, not disabled-gray.

## Motion

- Color/opacity transitions only (`transition-colors`, ~150ms). No layout animation on the
  board: lineups should feel stable.
- Respect `prefers-reduced-motion` for any future animation.

## Accessibility

- WCAG AA contrast enforced by `src/theme.test.ts` (both modes).
- Visible focus ring (`ring` token) on every interactive element.
- Icon-only buttons have `aria-label`; meaning is never carried by color alone.

## Changes from today (to-do)

1. ~~Team total as a hero number above the board~~ (already there, `text-4xl`).
2. ~~Navy blue as the accent~~ (done).
3. ~~Audit tables for `tabular-nums` and right-aligned score columns~~ (done).
4. ~~Phone layouts for Athletes and Meets~~ (done).

## Later: team themes

Once more teams use the app, each team picks a theme (a preset accent, e.g. navy, maroon, green,
plus light/dark values) stored on `teams` and applied by overriding `--color-brand`,
`--color-brand-foreground` and `--color-ring` on the app wrapper. Presets only, no free color
picker, so every theme can be contrast-tested in `src/theme.test.ts`.
