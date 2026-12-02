# Lineup Builder

Lineup planning for NCAA men's gymnastics teams (first team: Navy). Coaches build
meet lineups together, see each athlete's season stats and meet history, and get
lineup suggestions that respect the NCAA rules (12-athlete meet roster, 4-up/4-count,
extra all-around routines).

Built with React 19, TypeScript, Zustand, Tailwind CSS 4, shadcn/ui and Supabase
(auth, Postgres with row-level security, Realtime).

## Getting started

```bash
pnpm install
```

Create `.env.local` in the repo root with the hosted Supabase project's URL and
**publishable (anon) key** (Supabase dashboard → Project Settings → API). Never put
the `service_role` key here.

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
```

```bash
pnpm dev
```

Open http://localhost:5173. For sign-in links to work locally, add
`http://localhost:5173/**` under Supabase → Authentication → URL Configuration →
Redirect URLs.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server with hot reload |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm lint` | ESLint |
| `pnpm build` | Type check + production build |

## Database

The schema lives in `supabase/migrations/` and is applied in order (Supabase CLI
`supabase db push`, or the Supabase MCP tools). After a schema change, regenerate
`src/lib/supabase/types.ts` (see `docs/SUPABASE_TYPE_GENERATION.md`).

Score history is imported from score-sheet PDFs with the scripts in `scripts/import/`;
parsed data is kept in `data/`.

## More

- `CLAUDE.md` – architecture, domain rules and conventions
- `docs/DEPLOYMENT.md` – CI, Netlify and Supabase settings for production
- `docs/COLOR_SYSTEM.md` – colors and theming
