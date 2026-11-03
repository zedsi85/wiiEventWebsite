# WiiEvent Platform — Development Status

Updated: 2026-11-03

Legend: ✅ done and tested · 🟡 partial · ⬜ not started · ⛔ blocked

## Phase table

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Repository audit, architecture, monorepo scaffold, test database | ✅ |
| 1 | Database foundation, auth, RBAC, RLS, admin shell | ✅ |
| 2 | CRM, equipment catalog, warehouses, inventory engine | ✅ |
| 3 | Rental requests, availability, quotations, orders, returns | ✅ |
| 4 | Event briefs, proposal builder, budgets, project management, execution | ✅ |
| 5 | Staff, suppliers, procurement, logistics | ✅ |
| 6 | Finance: invoices, payments, expenses, profitability, reports | ✅ |
| 7 | Public website integration, notifications | ✅ |
| 8 | Security review, staging and production deployment | 🟡 runbook, CI and local stack done · hosted environments ⛔ (no credentials) |

## Verification (run on the merged code, 2026-11-03)

| Check | Command | Result |
| --- | --- | --- |
| Typecheck, all packages | `pnpm -r typecheck` | 0 errors |
| Lint | `pnpm --filter @wiievent/admin lint` | 0 problems |
| Unit tests, shared packages | `pnpm test:unit` | 14 passed |
| Unit tests, admin | `pnpm --filter @wiievent/admin test` | 129 passed |
| Database integration tests | `pnpm db:test:reset && pnpm --filter @wiievent/admin test:db` | 98 passed (8 files) |
| Production build | `pnpm --filter @wiievent/admin build` | OK — 69 pages, 260 API routes |
| End-to-end (local Supabase + Playwright) | see `docs/deployment/LOCAL_STACK.md` | 3 passed |

Scenarios from the brief covered by the database tests:
- Rental: 20 chairs + 10 speakers for 3 days, request → close (`tests/db/workflows.test.ts`).
- Event: TND 25,000 corporate event, brief → financial closure (`tests/db/workflows.test.ts`).
- Concurrency: two simultaneous 25-unit reservations on 30 units → exactly one succeeds; rental vs event conflicts; serialized asset overlap (`tests/db/inventory-engine.test.ts`).
- RLS and authorization in every domain test file.

## What exists

- **Database**: 20 migrations, 110 tables, 69 enums, RLS forced on every table, SQL workflow functions for every state change. Reference: `docs/database/SCHEMA.md`.
- **Admin app** (`apps/admin`): every sidebar section from the brief, all with list/detail pages, working actions, permission-gated buttons. Module docs in `docs/modules/*.md`.
- **API**: 260 route handlers under `/api/v1`, Zod-validated, permission-checked, audited; OpenAPI at `/api/v1/openapi.json`; public endpoints under `/api/v1/public/*` (CORS + rate limit + honeypot + idempotency).
- **PDFs**: quotation, pick list, proposal, purchase order, delivery note, invoice (with amount in French words), credit note — stored in a private bucket, served by signed URLs.
- **Website** (`apps/website`): live catalog, booking cart with availability and quote, quotation requests, 3-step event brief form. Falls back to static content if the API is unreachable.
- **Jobs & e-mail**: Inngest functions (hold expiry, daily operations digest, e-mail dispatch, website acknowledgements, PDF generation); Resend provider with logged fallback when no key is set.

## Known gaps

- **Hosted environments**: no Supabase, Vercel, Resend, Sentry or Inngest credentials were provided, so staging/production are not provisioned. `docs/deployment/README.md` is the runbook; `.env.example` lists every variable.
- **Node 22 required**: `@supabase/supabase-js` 2.118 needs native WebSocket. On Node 20 use `NODE_OPTIONS=--experimental-websocket`.
- **Tax**: stamp duty (timbre fiscal) and withholding tax are not modelled; the VAT report is indicative. The finance module is operational, not statutory accounting.
- **Not implemented**: CAPTCHA on public forms (honeypot + rate limit only), file uploads in the public brief form, quotation auto-expiry job, cancelling a shipped stock transfer, a credit-notes list page, account balances.
- **Typed RPC wrappers**: the events and rental services call their new SQL functions through a small untyped wrapper; types are now regenerated, so these can be switched to `db.rpc`.
- **Website hardening** (pre-existing): React development builds from CDN and an unpinned `lucide` script.

## How to run locally

```bash
nvm use 22                                        # or NODE_OPTIONS=--experimental-websocket on Node 20
pnpm install
pnpm db:test:up && pnpm db:test:reset             # disposable Postgres for tests
pnpm test:unit && pnpm --filter @wiievent/admin test && pnpm --filter @wiievent/admin test:db
npx supabase start                                # full local stack (auth, storage, API)
# copy keys from `npx supabase status -o env` into apps/admin/.env.local
node apps/admin/scripts/create-admin.mjs --email admin@wiievent.local --password '…' --name Admin
pnpm dev                                          # admin on http://localhost:3000
(cd apps/website && python3 -m http.server 8000)  # website on http://localhost:8000
```
