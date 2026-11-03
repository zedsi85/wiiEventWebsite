# WiiEvent Platform — Architecture

Status: living document. Updated at the end of every phase (see `DEVELOPMENT_STATUS.md`).

## 1. Goals

One unified backend that runs both WiiEvent divisions — equipment **rental** and
full **event production** — on a single inventory, a single CRM, a single finance
ledger and a single staff/supplier/logistics base. The public website at
`wiievent.com` stays as it is; the operations team works in `admin.wiievent.com`.

Operating defaults: Tunisia, currency **TND** (3 decimal places — millimes),
timezone **Africa/Tunis** for display, **UTC** for storage.

## 2. Repository layout

```
apps/
  website/        Existing public site (static, zero-build). Deployed as its own Vercel project.
  admin/          Next.js 15 App Router application: admin dashboard + /api/v1 backend.
packages/
  shared/         Pure TypeScript domain primitives: money (decimal), dates/timezone,
                  status enums + transition maps, error types, pagination, ids.
  validation/     Zod schemas for every API payload (request + response), shared by
                  route handlers, server services and (later) the website client.
  database/       Supabase client factories (browser / server-session / service-role),
                  generated `Database` types, typed query helpers.
  ui/             Brand tokens (CSS variables + Tailwind v4 theme) and React primitives
                  used by the admin app (buttons, inputs, tables, dialogs, badges, …).
supabase/
  config.toml     Local Supabase stack configuration (`npx supabase start`).
  migrations/     Versioned SQL migrations — the single source of truth for the schema,
                  RLS policies, functions and triggers.
  seed.sql        Reference data: roles, permissions, tax rates, equipment categories,
                  numbering sequences, default warehouse.
  tests/          SQL-level tests (RLS, inventory engine concurrency) run against a
                  disposable Postgres.
docs/
  INITIAL_AUDIT.md, ARCHITECTURE.md (this file), architecture/, database/, api/,
  workflows/, deployment/
DEVELOPMENT_STATUS.md
```

Package manager: **pnpm** workspaces. Each app is deployed independently on Vercel with
its Root Directory set to the app folder.

## 3. Technology choices

| Concern | Choice | Why |
| --- | --- | --- |
| App framework | Next.js 15.5 (App Router, React 19, TypeScript strict) | Server components for data-heavy admin screens; route handlers give us the REST backend on Vercel functions with no extra service. |
| Styling | Tailwind CSS v4 + design-system CSS variables | Tailwind's CSS-first theme maps 1:1 onto the existing tokens; no second design language. |
| Database | Supabase PostgreSQL | Required by brief; RLS, auth and storage in one place. |
| Identity | Supabase Auth (email + password, magic link optional) | Required by brief. |
| Authorization | Role-based, permission-granular; enforced in route handlers **and** in RLS via `app.has_permission()` | Defense in depth: the API rejects early with a clear error, the database rejects anyway if the API is bypassed. |
| Validation | Zod 4 | Required by brief; schemas also feed the OpenAPI document. |
| Money | `numeric(14,3)` in Postgres, `decimal.js` in TypeScript, strings over the wire | Exact arithmetic; TND millimes; never floats. |
| Background jobs | **Inngest** | Native Next.js route handler integration, durable retries, scheduled functions, local dev server, works on Vercel without long-running processes. Chosen over Trigger.dev because it needs no separate worker deployment. |
| Email | Resend behind an `EmailProvider` interface | Required by brief; without an API key emails are recorded in `email_logs` as `SKIPPED_NO_PROVIDER`. |
| PDF | `@react-pdf/renderer` in Node runtime route handlers | Required by brief; output stored in a private Storage bucket. |
| Monitoring | `@sentry/nextjs` | Required by brief; inert without DSN. |
| Rate limiting | Postgres-backed sliding window (`app.rate_limit_hit()`) behind a `RateLimiter` interface | No extra infrastructure required; swap to Upstash when desired. |
| API docs | OpenAPI 3.1 generated at runtime from the route registry + `z.toJSONSchema()` | Single source of truth: the same Zod schemas that validate requests. |
| Tests | Vitest (unit + integration against Docker Postgres), Playwright (E2E) | Integration tests exercise the real SQL (locks, exclusion constraints, RLS). |

## 4. Runtime topology

```
 wiievent.com (static)  ──fetch──▶  admin.wiievent.com/api/v1/public/*  (CORS: wiievent.com)
                                          │
 admin.wiievent.com (Next.js)             │
   ├─ app/(auth)/login                    │
   ├─ app/(admin)/…   server components ──┤──▶ Supabase (Postgres + RLS, Auth, Storage)
   ├─ app/api/v1/…    route handlers ─────┘        ▲
   └─ app/api/inngest  Inngest functions ──────────┘  (service role, explicit guards)
```

- **Browser → server**: the admin UI calls `/api/v1/*` (for mutations and lists) and
  server components read directly through the session-scoped Supabase client.
- **Server → database**: route handlers use a **session-scoped** client (RLS enforced).
  The **service-role** client is only used in (a) public website endpoints, (b)
  Inngest jobs, (c) user administration. It never reaches the browser.
- **Public website**: unauthenticated, rate-limited endpoints under `/api/v1/public`
  (catalog, availability, rental request, quotation request, event brief).

## 5. Application layering (inside `apps/admin/src`)

```
app/                      Next.js routes (pages + route handlers). Thin.
server/
  http/                   Route-handler toolkit: `defineRoute()` (auth → authz → zod →
                          handler → envelope), error mapping, pagination, idempotency,
                          CORS, rate limit, audit logging, OpenAPI registry.
  auth/                   Session helpers, permission checks, current-actor resolution.
  modules/<domain>/       One folder per business domain:
                            service.ts       business rules (pure where possible)
                            repository.ts    data access (typed Supabase queries / RPC)
                            routes.ts        route definitions registered under /api/v1
                            jobs.ts          Inngest functions for the domain (if any)
  pdf/                    Document templates and renderer.
  email/                  EmailProvider + templates.
  jobs/                   Inngest client and function index.
components/               Admin UI components (built on packages/ui).
lib/                      Client-side helpers (api client, formatting).
```

Business rules that are transactional or concurrency-sensitive (inventory
reservation, financial document issuing, numbering) live in **Postgres functions**
called through RPC, so they execute atomically with row locks. The TypeScript
service layer orchestrates, validates and translates errors.

## 6. Domains

| Domain | Owns |
| --- | --- |
| identity | profiles, roles, permissions, user_roles, role_permissions, user_activity_logs |
| crm | customers, customer_contacts, customer_addresses, customer_documents, customer_notes, leads, lead_activities |
| catalog | equipment_categories, equipment, equipment_images, equipment_attributes, equipment_pricing, equipment_price_rules |
| inventory | warehouses, warehouse_locations, inventory_assets, inventory_balances, inventory_movements, inventory_reservations, inventory_allocations, equipment_checkouts, equipment_returns, equipment_inspections, inventory_transfers, equipment_maintenance_records |
| rental | rental_requests(+items), rental_quotations(+items), rental_orders(+items), rental_deliveries, rental_returns, rental_deposits, rental_incidents |
| events | event_briefs, event_projects, event_project_contacts, event_proposals(+versions, sections, items), event_budgets(+items), event_milestones, event_tasks, event_task_comments, event_project_documents, event_project_activity_logs |
| procurement | suppliers, supplier_contacts, supplier_services, supplier_rate_cards, purchase_orders(+items), supplier_bills, supplier_payments |
| workforce | employees, freelancers, staff_skills, staff_availability, staff_assignments, staff_timesheets, staff_rates |
| logistics | vehicles, drivers, deliveries, delivery_items, delivery_routes, delivery_checklists, delivery_incidents |
| finance | financial_accounts, quotations(+items), invoices(+items), payments, payment_allocations, expenses, expense_categories, tax_rates, financial_transactions, project_cost_allocations, credit_notes, deposit_transactions |
| documents | documents, document_templates, document_versions |
| notifications | notifications, notification_preferences, email_logs |
| system | settings, numbering_sequences, audit_logs, rate_limits, idempotency_keys |

Shared rules:

- Customers, equipment, warehouses, staff, suppliers and finance are **shared** by
  rental and event production. There is one inventory.
- Every business table has `id uuid`, `created_at`, `updated_at`, and where relevant
  `created_by`/`updated_by` (profile ids) and an explicit `status` column backed by a
  Postgres enum.
- Audit history: row-level change capture into `audit_logs` via a generic trigger on
  sensitive tables, plus explicit activity logs (`user_activity_logs`,
  `lead_activities`, `event_project_activity_logs`).

## 7. Inventory engine (the critical core)

Single commitment table: `inventory_reservations`.

```
equipment_id, warehouse_id, quantity, period tstzrange (UTC),
status  ∈ {HELD, CONFIRMED, FULFILLED, RELEASED, EXPIRED}
source_type ∈ {RENTAL_ORDER, EVENT_PROJECT, MAINTENANCE, INTERNAL}
source_id, asset_id (serialized only), expires_at (for HELD)
```

- **Availability** for `(equipment, warehouse, period)` =
  `on_hand − peak_concurrent_commitments(period)` where commitments are active
  reservations (HELD not expired, CONFIRMED, FULFILLED) + maintenance periods.
  Peak concurrency is computed with a sweep over interval boundaries, so two
  bookings that do not overlap each other are not double-counted.
- **Bulk** reservation: `app.reserve_inventory()` locks the `inventory_balances`
  row (`SELECT … FOR UPDATE`), recomputes peak usage inside the transaction and
  inserts or raises `INSUFFICIENT_STOCK`. Two concurrent transactions for the last
  units serialize on the lock; the second one sees the first one's row and fails.
- **Serialized** reservation: the same function additionally sets `asset_id`; a
  database **exclusion constraint** `(asset_id WITH =, period WITH &&)` over active
  rows makes an overlapping reservation of the same physical asset impossible
  regardless of application bugs.
- **Allocation** (`inventory_allocations`) assigns concrete assets/quantities to a
  reservation at pick/checkout time. It never changes availability on its own
  (it is a child of the reservation) — no double subtraction.
- **Maintenance** blocks are reservations with `source_type = MAINTENANCE`.
- **Expiry**: HELD reservations carry `expires_at`; an Inngest cron marks them
  `EXPIRED`; `app.availability()` already ignores expired holds so a late cron never
  blocks stock.
- Every physical change (receipt, transfer, checkout, return, write-off, adjustment)
  is an `inventory_movements` row; `inventory_balances` is maintained by trigger from
  movements and is the quantity source of truth per warehouse.
- Negative availability is impossible by construction (check in the locked function +
  `quantity > 0` checks + exclusion constraint).

## 8. Finance rules

- All amounts `numeric(14,3)`; computations in SQL or `decimal.js`; rounding
  half-up at 3 decimals per line, totals summed from rounded lines.
- Tax rates are rows in `tax_rates` (code, rate, valid_from/to). Line items store
  the **rate value at issue time**, never a reference that can drift.
- Issued documents (invoices, credit notes, issued quotations) are **immutable**: a
  trigger rejects updates to monetary columns once `status ≠ DRAFT`. Corrections are
  credit notes or new versions.
- Numbering: `app.next_document_number(kind)` uses per-kind, per-year sequences in
  `numbering_sequences` with `SELECT … FOR UPDATE` → gap-free, configurable prefix.
- Separate concepts kept separate: **invoiced** (sum of issued invoices), **collected**
  (sum of allocated payments), **outstanding** (invoiced − collected − credit notes),
  **estimated cost** (proposal/budget), **actual cost** (expenses + bills + timesheets +
  internal allocation cost), **gross profit** = revenue − actual cost.
- Internal equipment use on event projects is costed through an **internal cost
  policy** (`equipment.internal_daily_cost` or a category default) into
  `project_cost_allocations`; it never creates an `expenses` row.
- Payments are recorded through a `PaymentProvider` abstraction; only the
  `manual` provider (cash, bank transfer, cheque, card terminal) exists until a
  Tunisian online provider is selected. No simulated gateway.

## 9. Security model

- Supabase Auth issues the JWT; `profiles` mirrors `auth.users` (trigger on signup).
- RBAC: `roles` ↔ `permissions` (strings like `rental.orders.confirm`) through
  `role_permissions`; users get roles through `user_roles`. Super Admin has `*`.
- `app.has_permission(text)` (SECURITY DEFINER, STABLE) reads the caller's permissions
  from the JWT subject; every RLS policy is written as
  `USING (app.has_permission('<domain>.<resource>.read'))` /
  `WITH CHECK (app.has_permission('…write'))`. Default deny: RLS is enabled and
  forced on every business table, no policy ⇒ no access.
- Route handlers resolve the session, check the permission in TypeScript (clear 403),
  then run queries with the session client — the database checks again.
- Service role: server-only env var, used in explicit, documented places.
- Storage: private buckets (`documents`, `equipment-images`, `customer-files`);
  access through short-lived signed URLs produced server-side.
- Public endpoints: rate-limited, CORS-restricted, Zod-validated, idempotent on
  client-supplied keys, never trusting prices/availability from the client.
- Audit: `audit_logs` (row changes) + `user_activity_logs` (who did what through the API).

## 10. Background jobs (Inngest)

| Function | Trigger | Purpose |
| --- | --- | --- |
| `inventory/expire-holds` | cron every 5 min | Expire HELD reservations past `expires_at`. |
| `notifications/dispatch` | event `notification.created` | Fan out to in-app + email per preferences. |
| `email/send` | event `email.requested` | Send through provider, record `email_logs`. |
| `digest/daily-operations` | cron 06:00 Africa/Tunis | Upcoming deliveries, returns, events, task deadlines. |
| `finance/overdue-invoices` | cron daily | Outstanding-balance notifications. |
| `maintenance/alerts` | cron daily | Assets due for inspection/maintenance. |

## 11. Environments and deployment

- Supabase: three projects (dev, staging, prod); migrations applied with
  `supabase db push` from CI (staging on merge to `main`, prod manually approved).
- Vercel: two projects per environment set — `wiievent-website` (root `apps/website`)
  and `wiievent-admin` (root `apps/admin`); preview deployments on PRs.
- Secrets only in Vercel/Supabase/GitHub secret stores; `.env.example` documents them.
- Backups: Supabase PITR (prod), daily logical dump workflow documented in
  `docs/deployment/`.

See `docs/database/` for the schema reference, `docs/api/` for the OpenAPI document
and conventions, `docs/workflows/` for the rental and event lifecycles.
