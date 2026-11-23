# Deployment

Two Vercel projects + three Supabase projects (development, staging, production).

## Supabase projects

| Environment | Purpose | Migrations applied by |
| --- | --- | --- |
| development | shared dev database, optional (most developers run `npx supabase start` locally) | developers (`supabase db push`) |
| staging | mirrors production, receives every merge to `main` | GitHub Actions job `migrations-staging` |
| production | live data | manual, reviewed: `supabase link --project-ref <prod> && supabase db push` |

Settings to apply on each project:

- **Auth → Providers**: Email enabled, *Disable sign-ups* (accounts are created by admins). Minimum password length 10.
- **Auth → URL configuration**: Site URL = admin URL; Redirect URLs include `https://admin.wiievent.com/auth/callback` (and the Vercel preview pattern `https://*-wiievent.vercel.app/auth/callback` on staging).
- **Storage**: buckets `documents`, `equipment-images`, `customer-files` are created by migration `0014_storage` as **private**. Verify they are not public.
- **Database → Backups**: production on a paid plan with Point-in-Time Recovery; additionally the `backup-nightly` workflow below keeps logical dumps.
- **API**: keep the service-role key out of every browser-facing env var; it is only set on Vercel as `SUPABASE_SERVICE_ROLE_KEY` (server runtime).

## Vercel projects

| Project | Root directory | Framework | Domain |
| --- | --- | --- | --- |
| `wiievent-website` | `apps/website` | Other (static, no build) | `wiievent.com`, `www.wiievent.com` |
| `wiievent-admin` | `apps/admin` | Next.js | `admin.wiievent.com` |

The website project needs no environment variables. **After this repository
restructuring, update the existing website project's Root Directory to `apps/website`**
(Project → Settings → General → Root Directory); nothing else changes.

Admin project environment variables (Production and Preview, from `.env.example`):

```
NEXT_PUBLIC_SUPABASE_URL          https://<ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY     anon / publishable key
SUPABASE_SERVICE_ROLE_KEY         service role key  (server only — never NEXT_PUBLIC_)
NEXT_PUBLIC_APP_URL               https://admin.wiievent.com
NEXT_PUBLIC_WEBSITE_URL           https://wiievent.com
PUBLIC_API_ALLOWED_ORIGINS        https://wiievent.com,https://www.wiievent.com
APP_SIGNING_SECRET                32+ random characters (openssl rand -hex 32)
BREVO_API_KEY / EMAIL_FROM        transactional e-mail (Brevo)
SENTRY_DSN / NEXT_PUBLIC_SENTRY_DSN / SENTRY_ORG / SENTRY_PROJECT / SENTRY_AUTH_TOKEN
INNGEST_EVENT_KEY / INNGEST_SIGNING_KEY   from the Inngest app (sync URL: https://admin.wiievent.com/api/inngest)
```

Vercel function settings: Node.js 22 runtime, region closest to Tunisia (`fra1` Frankfurt or `cdg1` Paris).
Security headers are set in `next.config.ts`.

### Inngest

1. Create an Inngest app, copy the event key and signing key into Vercel.
2. After the first production deploy, **sync** the app at `https://admin.wiievent.com/api/inngest`
   (Inngest dashboard → Apps → Sync). The cron functions (hold expiry every 5 min,
   daily operations digest 06:00 Africa/Tunis, email dispatch every 2 min) start automatically.
3. Locally: `pnpm --filter @wiievent/admin inngest:dev` alongside `pnpm dev`.

### First admin account

```bash
cd apps/admin
node scripts/create-admin.mjs --email admin@wiievent.com --password '<strong password>' --name "Admin"
```

(uses `SUPABASE_SERVICE_ROLE_KEY` from `apps/admin/.env.local` or the shell).

## CI/CD (`.github/workflows/ci.yml`)

- Every PR / push: typecheck, unit tests, migrations + integration tests against a
  disposable Postgres service container, admin build.
- Push to `main`: migrations are pushed to **staging** (environment protection rules
  in GitHub can require a reviewer). Vercel builds previews for PRs and production for `main`.
- Production migrations are applied manually from a reviewed checkout:

```bash
supabase link --project-ref <prod-ref>
supabase db push --dry-run     # inspect
supabase db push
```

Migrations are additive. Never edit an applied migration; add a new one. Destructive
changes (drop column/table) must be split into "stop writing" → deploy → "drop" in a
later release, and are never run automatically.

## Backups & rollback

- **Database**: Supabase PITR (production). Logical dump for cold storage:
  `supabase db dump --linked -f backups/wiievent-$(date +%F).sql` (run from a trusted
  machine; store encrypted, e.g. in a private bucket with lifecycle rules).
- **Storage**: documents are immutable per version (`document_versions`); enable
  bucket versioning / replication at the provider level for disaster recovery.
- **Application rollback**: Vercel → Deployments → *Promote to Production* on the
  previous healthy deployment. Migrations are backward-compatible by policy, so a
  previous app version keeps working on the newer schema.
- **Schema rollback**: write a forward migration that reverses the change; restore
  from PITR only for data loss incidents.

## Monitoring

- Sentry for errors and traces (server + client), release tagged with the Vercel git SHA.
- `/api/health` returns `{ status, database, version }` — wire it to an uptime monitor.
- Supabase dashboard: slow query log, connection usage; alerts on CPU/disk.
- Inngest dashboard: failed function runs (retries are automatic).

## Checklist before go-live

- [ ] Website Vercel project Root Directory = `apps/website`; site renders identically.
- [ ] `admin.wiievent.com` DNS CNAME → Vercel; HTTPS active.
- [ ] Supabase Auth sign-ups disabled; redirect URLs set.
- [ ] Buckets private; `SUPABASE_SERVICE_ROLE_KEY` only on the server.
- [ ] Migrations applied; `seed.sql` **not** applied to production (reference data only via migrations).
- [ ] Settings → `company.identity` filled (printed on PDFs); tax rates verified.
- [ ] Super Admin created; other staff invited with least-privilege roles.
- [ ] Inngest app synced; cron functions visible.
- [ ] Resend domain verified (SPF/DKIM) for `wiievent.com`.
- [ ] Sentry DSNs set; a test error appears in Sentry.
- [ ] PITR enabled; first logical dump stored.
