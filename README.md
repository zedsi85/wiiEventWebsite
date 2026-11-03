# WiiEvent Platform

Monorepo for WiiEvent — event equipment rental and full event production in Tunisia.

| Path | What |
| --- | --- |
| `apps/website` | Public website (`wiievent.com`). Static, zero-build. Unchanged from the original repository. |
| `apps/admin` | Admin dashboard + REST backend (`admin.wiievent.com`). Next.js 15, Supabase. |
| `packages/*` | Shared TypeScript packages: `shared` (money, dates, enums), `validation` (Zod), `database` (Supabase clients + types), `ui` (brand tokens + primitives). |
| `supabase/` | SQL migrations, seed, SQL tests, local stack config. |
| `docs/` | Audit, architecture, database, API, workflows, deployment. |

Start with `DEVELOPMENT_STATUS.md` for progress and `docs/ARCHITECTURE.md` for design.

## Quick start

```bash
pnpm install
cp .env.example apps/admin/.env.local      # fill in Supabase keys (or use `npx supabase start`)
pnpm db:test:up && pnpm db:test:reset      # disposable Postgres + migrations + seed
pnpm test                                  # unit + integration tests
pnpm dev                                   # admin app on http://localhost:3000
```
