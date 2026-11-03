# Working brief for domain builders

You are implementing one business domain of the WiiEvent platform (admin app + API)
on top of a finished, tested foundation. Read this file completely before writing code.

## 1. What already exists (do not rebuild)

- Monorepo at the repository root, pnpm workspaces. Apps: `apps/admin` (Next.js 15 App
  Router, React 19, TypeScript strict, Tailwind v4), `apps/website` (static site).
  Packages: `@wiievent/shared` (money/dates/enums/errors), `@wiievent/validation` (Zod 4
  schemas), `@wiievent/database` (Supabase typed clients + generated `Database` types),
  `@wiievent/ui` (brand tokens + React primitives).
- Database: `supabase/migrations/*.sql` — **complete schema for every domain**, with RLS,
  triggers, numbering, workflow functions (SQL), notifications, storage policies.
  `docs/database/SCHEMA.md` lists all tables, enums and functions. All SQL functions
  callable through `db.rpc("<name>", {...})` are in the `public` schema and assert
  permissions internally. Custom SQLSTATEs `WE001..WE007` are mapped to `AppError`.
- Reference implementations to copy patterns from:
  - `apps/admin/src/server/modules/identity/{service,routes}.ts` and `.../crm/{service,routes}.ts`
  - pages: `apps/admin/src/app/(admin)/customers/**`, `.../system/users/**`, `.../system/roles/**`, dashboard `apps/admin/src/app/(admin)/page.tsx`
  - route files: `apps/admin/src/app/api/v1/customers/**/route.ts` (two-line re-exports)
- Toolkit: `src/server/http/route.ts` (`defineRoute`), `errors.ts` (`throwIfError`),
  `pagination.ts` (`applyPage`), `src/server/auth/session.ts` (`requirePermission`,
  `getSession`), `src/lib/permissions.ts` (client-safe `hasPermission`), `src/lib/api-client.ts`
  (`api.get/post/patch/delete`, `errorMessage`), `src/lib/format.ts` (`money`, `date`,
  `dateTime`, `label`, `percent`), `src/lib/search-params.ts` (`parsePage`, `str`),
  `src/components/data/data-table.tsx` (`DataTable`, `FilterSelect`), UI primitives from
  `@wiievent/ui` (`PageHeader`, `Panel*`, `Stat`, `Badge`+`statusTone`, `Button`, `Field`,
  `Input`, `Select`, `Textarea`, `Checkbox`, `Dialog*`, `Menu*`, `Tabs*`, `Table*`,
  `DescriptionList`, `EmptyState`, `Tooltip`, `Skeleton`, `cn`).
- PDFs: `src/server/pdf/base.tsx` (`BrandedDocument`, `LinesTable`, `Totals`),
  `storage.ts` (`renderAndStore`, `signedDocumentUrl`), `generate.ts`
  (`registerGenerator`, `companyIdentity`). E-mail: `src/server/email/send.ts`
  (`queueEmail`) + `templates.ts`. Jobs: `src/server/jobs/{client,functions}.ts` (Inngest).
- Conventions: `docs/architecture/MODULE_CONVENTIONS.md` (read it), `docs/api/README.md`,
  workflow walkthroughs in `docs/workflows/*.md`.

## 2. File ownership (hard rule — six builders work in parallel)

You may create/edit **only**:
- `packages/validation/src/<your domain files>.ts` (already stubbed; fill them)
- `apps/admin/src/server/modules/<your module>/**` (stubs `routes.ts`, `documents.tsx` exist — fill them; add `service.ts`, more files freely)
- `apps/admin/src/app/api/v1/<your resources>/**/route.ts`
- `apps/admin/src/app/(admin)/<your sections>/**`
- `apps/admin/src/components/<your domain>/**` (domain-specific components)
- `apps/admin/tests/db/<your domain>*.test.ts`, `apps/admin/tests/unit/<your domain>*.test.ts`
- `docs/modules/<your domain>.md` (short summary of what you built)
- a **new** migration only if truly required: `supabase/migrations/20261103000<NN>_<domain>.sql` with the number assigned in your task; additive only.

Never edit: existing migrations, `supabase/seed.sql`, `packages/ui/**`, `packages/shared/**`,
`packages/database/**` (except regenerating types, see §5), `src/server/http/**`,
`src/server/auth/**`, `src/config/navigation.ts`, `src/server/api/all-routes.ts`,
`src/server/pdf/all-generators.ts`, `packages/validation/src/index.ts`, `common.ts`, other
domains' files, `DEVELOPMENT_STATUS.md`. Need a shared primitive? Build it inside your own
`src/components/<domain>/` folder. The navigation already contains your pages' paths —
implement exactly those paths.

## 3. Pitfalls already discovered

- Zod **4**: `z.uuid()`, `z.email()`, `z.iso.datetime({ offset: true })`, `z.iso.date()`;
  reuse `uuid`, `money`, `moneyNonNegative`, `percent`, `pageQuery`, `period`, `idParam`
  from `@wiievent/validation` (`common.ts`).
- Supabase types map `numeric` columns to `number`: convert validated money strings with
  `Number(x)` when inserting/updating; return DB values as-is (API shows them as numbers
  coming from PostgREST — format with `money()`).
- Embedded selects: when a table has **two** FKs to the same table, disambiguate:
  `owner:profiles!customers_owner_id_fkey(id,full_name)`. FK names are
  `<table>_<column>_fkey`. `audit_logs.actor_id` has no FK (join manually).
- `tstzrange` columns come back as strings like `["2027-06-10 08:00:00+00","2027-06-12 18:00:00+00")`;
  parse with a small helper (split on `,` and strip brackets/quotes); send ranges to RPCs as
  `[start,end)` strings (`` `[${startIso},${endIso})` ``).
- Client components (`"use client"`) must import `hasPermission`/`Actor` from
  `@/lib/permissions`, never from `@/server/auth/session` (server-only).
- Pages: `export const dynamic = "force-dynamic"`; `params`/`searchParams` are Promises
  (`await`). Fetch with the session client from `requirePermission(...)` so RLS applies;
  pass plain data to client components; mutate through `api.*` then `router.refresh()`.
- Workflow transitions go through the SQL functions (`db.rpc`) — never update `status`
  columns directly from the API. `throwIfError(await db.rpc(...))`.
- Route files only re-export handlers (`export const GET = listX;`). Each `defineRoute`
  needs `permission` (any-of), `summary`, `tags`; add `audit: { action, entityType }` to
  mutations and `idempotent: true` to creates.
- Money over the API = decimal strings; never compute totals in TS for persistence (triggers
  and SQL functions do it); use `computeLine` from `@wiievent/shared/money` only for previews.
- Lucide icon names must exist in `lucide-react` (check `node_modules/lucide-react/dist/lucide-react.d.ts` if unsure).
- `radix-ui` unified package: `import { Dialog, Popover } from "radix-ui"` (see `packages/ui/src/components/overlays.tsx`).
- Keep the brand look: ivory page, white panels with hairline borders, ink primary buttons,
  voltage accents, mono eyebrows, tabular numbers. No decorative gradients, no fake KPIs.
  Every button must do something real.

## 4. Definition of done for your domain

For each screen in your scope: list page (DataTable with search/sort/pagination/filters),
detail page, create/edit dialogs or forms, every workflow action wired to its SQL function,
PDF where specified, permission-gated actions (`hasPermission`), empty states, error toasts.
For the API: Zod-validated routes under `/api/v1/...` registered in your `routes.ts`.
Tests: at least one `tests/db/<domain>.test.ts` (SQL-level, using `tests/db/helpers.ts`)
covering your main flow + RLS denial, and unit tests for any non-trivial TS logic.
Docs: `docs/modules/<domain>.md` (screens, routes, functions used, gaps).

## 5. Verification (run before you report)

```bash
cd <repo root>
pnpm --filter @wiievent/admin typecheck            # 0 errors in YOUR files (other builders work in parallel; ignore errors in files you don't own)
pnpm --filter @wiievent/validation typecheck
# SQL tests on YOUR OWN database (the default one is shared — do not reset it):
export TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54339/wiievent_<domain>
node scripts/db/reset.mjs                            # creates the db, applies all migrations + seed
SKIP_DB_RESET=1 pnpm --filter @wiievent/admin exec vitest run --config vitest.db.config.mts tests/db/<domain>
# Do NOT run `next build`: six builders share apps/admin/.next. The integrator runs the build after merging.
```

If you added a migration: `node scripts/db/gen-types.mjs` regenerates
`packages/database/src/types/database.ts` (uses `TEST_DATABASE_URL`).

Do not commit. Report: files created, routes, pages, tests + results, anything left undone.
