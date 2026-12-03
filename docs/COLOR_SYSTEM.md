# Color System

All colors live in `src/index.css`: light values in `@theme`, dark overrides in `.dark`.
The palette is mostly neutral (near-black / off-white / grays, soft charcoal in dark mode) with
one accent color, `brand` (Navy blue `#00205B`, lifted in dark mode), used sparingly. Selectable
per-team themes come later: see `docs/DESIGN.md`.

## Tokens

| Token | Use |
|-------|-----|
| `background` / `foreground` | Page surface and default text |
| `card`, `popover` (+ `-foreground`) | Raised surfaces |
| `primary` (+ `-foreground`) | Main actions and selected tabs (near-black / near-white, no hue) |
| `brand` (+ `-foreground`) | The single accent: logo, event labels, counting-slot stripe, roster chips, focus ring. Keep it sparing |
| `secondary` (+ `-foreground`) | Less prominent filled elements |
| `muted` / `muted-foreground` | Quiet surfaces / secondary text |
| `accent` (+ `-foreground`) | Hover/focus/selected **surface** (shadcn convention), not a highlight or text color |
| `destructive` (+ `-foreground`) | Errors and delete actions (also used as text) |
| `border`, `input`, `ring` | Lines, field borders, focus rings |

## Rules

- Use only semantic tokens (`bg-primary text-primary-foreground`). No raw palette colors
  (`bg-zinc-800`, `text-white`) and no `dark:` color overrides; dark mode comes from the tokens.
- Always pair a filled token with its own `-foreground`.
- `src/theme.test.ts` enforces this: every text token must reach WCAG AA (4.5:1) on every
  surface in both modes, and `.tsx` files may not use raw palette colors or `text-accent`.
  When changing a color, run `pnpm test`.
