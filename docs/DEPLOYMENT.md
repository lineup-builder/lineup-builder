# Deployment

## Branches and pull requests

- `main` is the only long-lived branch and is what production runs.
- Work happens on short-lived branches, merged into `main` with a pull request.
- CI (`.github/workflows/ci.yml`) runs on every pull request into `main` and every
  push to `main`: **Lint**, **Test**, **Type Check** and **Build**.
- If a pull request shows checks "waiting" but the Actions tab has no run, close and
  reopen the pull request to send GitHub a fresh event.

`scripts/setup-branch-protection.sh` can require these checks on `main` via the
GitHub CLI (it also requires one approving review; drop that for a solo developer).

## Netlify

Netlify builds `main` with `pnpm build` and publishes `dist/` (`netlify.toml`;
all routes fall back to `index.html`).

Required environment variables (Netlify → Site configuration → Environment
variables), for Production and Deploy Previews:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the publishable (anon) key, never `service_role` |

Without them the deployed site loads blank (the app stops at startup).

## Supabase

- **Auth → URL Configuration:** set Site URL to the production Netlify URL, and add
  it as a Redirect URL with `/**` (plus `http://localhost:5173/**` for local
  development). Otherwise magic links and password resets send people to the wrong
  address.
- **Auth → Emails / SMTP:** the built-in email service sends only a few emails per
  hour. Connect your own SMTP provider before sending coach invites.
- **Schema:** apply new files from `supabase/migrations/` before deploying code that
  needs them. Migrations are written to stay compatible with the code already on
  `main` (for example, new RPC parameters have defaults).
- **Paused project:** after a free-tier project is restored, restart it once
  (Project Settings → General → Restart) so the auth service applies its own pending
  migrations; otherwise sign-in can fail with "Database error granting user".
