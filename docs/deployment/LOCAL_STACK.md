# Local full stack (Supabase + admin + website) and the e2e suite

Verified on 2026-11-03 (macOS, Docker Desktop, Node 20.13, Supabase CLI 3.0.0, Playwright 1.64).

```
 website  http://localhost:8000  (python3 -m http.server, apps/website)
    │ fetch /api/v1/public/*  (CORS: PUBLIC_API_ALLOWED_ORIGINS)
 admin    http://localhost:3000  (next dev, apps/admin)
    │ supabase-js (anon/session + service role)
 Supabase http://127.0.0.1:54321 (API)  ·  postgres 127.0.0.1:54322  ·  Mailpit http://127.0.0.1:54324
```

## 1. Start Supabase

```bash
npx supabase start -x studio,imgproxy,logflare,vector,edge-runtime,realtime,pooler   # first run pulls images (minutes)
npx supabase status -o env                                                          # ANON_KEY, SERVICE_ROLE_KEY, DB_URL…
```

The first start applies every `supabase/migrations/*.sql` and `supabase/seed.sql` (check:
`select count(*) from supabase_migrations.schema_migrations` on `postgresql://postgres:postgres@127.0.0.1:54322/postgres`).
`npx supabase db reset` re-applies migrations + seed.

> **Known issue — e-mail login disabled.** `supabase/config.toml` has `[auth.email] enable_signup = false`. With CLI v3 this
> key turns the **e-mail provider off** (`/auth/v1/token` answers `email_provider_disabled`), so nobody can sign in to the
> admin. Fix (owner of `config.toml`): set `[auth.email] enabled = true` (or `enable_signup = true`) and keep
> `[auth] enable_signup = false`, which still blocks self-registration (`signup_disabled`). Until then, run the stack from a
> patched copy (this is how the e2e run below was done):
>
> ```bash
> W=/tmp/wiievent-stack && rm -rf $W && mkdir -p $W && cp -R supabase $W/
> # edit $W/supabase/config.toml by hand:  [auth.email]  enable_signup = true
> npx supabase stop && npx supabase start --workdir $W -x studio,imgproxy,logflare,vector,edge-runtime,realtime,pooler
> ```
> (`project_id` is the same, so the database volume and keys are reused.)

## 2. Configure the admin app

`apps/admin/.env.local` (git-ignored):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY>
SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY>
SUPABASE_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_WEBSITE_URL=http://localhost:8000
PUBLIC_API_ALLOWED_ORIGINS=http://localhost:8000,http://127.0.0.1:8000,https://wiievent.com,https://www.wiievent.com
APP_SIGNING_SECRET=<32+ random chars>
# Leave INNGEST_EVENT_KEY / BREVO_API_KEY empty: acknowledgements are recorded in email_logs as SKIPPED_NO_PROVIDER.
```

> **Node 20 needs a flag.** `@supabase/supabase-js` 2.118 throws `Node.js detected but native WebSocket not found` when a client
> is created on Node < 22. Use Node 22+, or prefix every Node command that creates a Supabase client with
> `NODE_OPTIONS=--experimental-websocket` (Node ≥ 20.10). Production (Vercel) should run Node 22.

Create an administrator:

```bash
NODE_OPTIONS=--experimental-websocket node apps/admin/scripts/create-admin.mjs --email admin@wiievent.local --password 'Admin12345!' --name Admin
```

## 3. Run the apps

```bash
NODE_OPTIONS=--experimental-websocket pnpm --filter @wiievent/admin dev      # http://localhost:3000
(cd apps/website && python3 -m http.server 8000)                              # http://localhost:8000
```

On `localhost` the website calls `http://localhost:3000` automatically (`js/api.js`); `?api=http://host:port` overrides it.
In production it uses `<meta name="wii-api-base" content="https://admin.wiievent.com">`.

Smoke test: `curl -s 'http://localhost:3000/api/v1/public/catalog?pageSize=2' -H 'Origin: http://localhost:8000'` — see
`docs/api/public.md` for every endpoint.

In dev mode each website submission takes ~3 s: `queueEmail` first tries the Inngest dev server (not running) with retries
before delivering inline. Start `pnpm --filter @wiievent/admin inngest:dev` and set `INNGEST_DEV=1` to use the real jobs.

## 4. End-to-end suite (Playwright)

```bash
pnpm --filter @wiievent/admin exec playwright install chromium     # once
pnpm --filter @wiievent/admin exec playwright test                 # = pnpm --filter @wiievent/admin test:e2e
```

`apps/admin/playwright.config.ts` starts the admin dev server (with the WebSocket flag on Node < 22) and the website
http.server unless they already run (`reuseExistingServer`). Specs in `apps/admin/tests/e2e/`:

| Spec | Flow |
| --- | --- |
| `admin-customers.spec.ts` | login → dashboard → customers list → create customer → find it in the list → open it |
| `website-booking.spec.ts` #1 | live catalog → equipment detail modal → add 20 chairs → dates → availability + live quote → contact form → BOOKING request; asserts the request via `GET /api/v1/rentals/requests?q=<number>` (admin session) **and** SQL (source WEBSITE, items, `rentalRequestAck` e-mail log) |
| `audit-pages.spec.ts` | Overview › Activity lists entries; System › Audit logs lists entries and opens a change detail |
| `equipment-photos.spec.ts` | New equipment dialog with an 18 MB photo → stored once as a ≤ 1600 px WebP primary image → permanent public URL (type, cache header, dimensions) → website card, detail view and saved cart use it → 404 once the item is deactivated |
| `website-booking.spec.ts` #2 | nav "Plan Your Event" → 3-step brief → submit; asserts the `event_briefs` row in SQL |

Environment overrides: `E2E_ADMIN_URL`, `E2E_WEBSITE_URL`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`,
`E2E_DATABASE_URL` (default `postgresql://postgres:postgres@127.0.0.1:54322/postgres`).
Website submissions are rate-limited to 10 per 10 min per IP: re-running the suite many times in a row hits `429`
(reset with `delete from public.rate_limits;` or wait).

## 5. Stop

```bash
npx supabase stop            # keeps the data volume (add --no-backup to drop it)
# stop the dev server / http.server with Ctrl-C (or kill the processes on :3000 / :8000)
```
