# Database

PostgreSQL on Supabase. Everything lives in version-controlled SQL under `supabase/`.

| Path | Purpose |
| --- | --- |
| `supabase/migrations/<timestamp>_<domain>.sql` | Ordered, additive migrations. Applied by `supabase db push` (hosted) or `supabase start` (local), and by `scripts/db/reset.mjs` (tests). |
| `supabase/seed.sql` | Development/staging reference data (warehouse, categories, 20 equipment items with pricing and stock, suppliers, vehicles, staff, customers). Never applied to production. |
| `supabase/tests/00_supabase_shim.sql` | Test-only shim that recreates `auth.*`, roles and a minimal `storage` schema on plain Postgres. |
| `scripts/db/*.mjs` | Test-database tooling: `up` (Docker container), `reset` (recreate + shim + migrations + seed), `migrate` (apply new), `sql` (ad-hoc), `gen-types` (Supabase TypeScript types), `schema-doc` (regenerates `SCHEMA.md`). |
| `docs/database/SCHEMA.md` | Generated reference of tables, enums, views and functions. |

## Migration order and contents

| # | File | Contents |
| --- | --- | --- |
| 01 | foundation | extensions, `app` schema helpers (`set_updated_at`, actor columns, audit trigger, custom error codes), `audit_logs`, `settings`, gap-free numbering, idempotency keys, rate limiter |
| 02 | identity_rbac | `profiles` (synced from `auth.users`), `roles`, `permissions`, `user_roles`, `role_permissions`, `user_activity_logs`, `app.has_permission()`, `app.apply_rls()`, permission catalog, 12 system roles, default settings |
| 03 | crm | customers, contacts, addresses, documents, notes, leads, lead activities, lead transitions, `search_customers` |
| 04 | catalog | categories, equipment, images, attributes, pricing, price rules, `price_rental_line` pricing engine |
| 05 | inventory | warehouses, locations, assets, balances, movements, reservations (exclusion constraint), allocations, checkouts, returns, inspections, transfers, maintenance; the availability/reservation engine functions |
| 06 | finance_core | tax rates, `app.compute_line()` exact line arithmetic, shared quotation enums |
| 07 | rental | requests, quotations, orders, deliveries, returns, deposits, incidents; full rental workflow functions |
| 08 | events | briefs, projects, proposals (versioned), budgets, milestones, tasks, requirements, timeline, checklists, incidents; event workflow functions incl. `approve_event_proposal` |
| 09 | procurement | suppliers, services, rate cards, purchase orders, supplier bills & payments |
| 10 | workforce | employees, freelancers, skills, rates, availability, assignments (exclusion constraint), timesheets, `assign_staff` |
| 11 | logistics | vehicles, drivers, deliveries (vehicle/driver exclusion), items, routes, checklists, incidents, `plan_delivery` |
| 12 | finance | accounts, invoices (immutable once issued), payments & allocations, expenses, ledger, cost allocations, credit notes, deposit transactions, profitability functions |
| 13 | documents_notifications | document registry + versions, notifications, preferences, e-mail log, notification triggers, `run_scheduled_notifications` |
| 14 | storage | private buckets and object policies |
| 15 | analytics | `dashboard_kpis`, `equipment_utilization`, `cash_flow`, `receivables_aging`, `activity_feed` |
| 16 | catalog_inventory | transfer numbering trigger; `schedule_maintenance` no longer needs reservation rights |
| 17 | rental | `rental_assignable_users()` for the assign-to-user picker |
| 18 | events | `assign_event_brief`, `decline_event_brief`, `reject_event_proposal`, `revise_event_budget`, `approve_event_budget`, budget estimate trigger |
| 19 | operations | fix: partly received purchase orders can now reach RECEIVED; `receive_purchase_order` per-line receipts |
| 20 | finance | fix: cancelling a payment allocated to a supplier bill; `cancel_payment`, `transition_supplier_bill`, `payables_aging`, `vat_summary`, profitability list functions, expense transition guard |
| 21 | audit_read_grant | fix: `grant select on audit_logs to authenticated` (0001 revoked it, so the `audit_select` policy never applied and Audit logs / Activity failed with "permission denied") |

## Rules

1. **Additive only.** Never edit a migration that has been applied to staging or
   production; add a new file. Destructive changes are staged over two releases.
2. **RLS everywhere.** New tables call `app.apply_rls(table, read_perm, write_perm)`
   (or write explicit policies) and `revoke all … from anon`. `anon` never reads business tables.
3. **Business operations are SQL functions** (`security definer` + `app.assert_permission(...)`),
   so they run atomically and are reusable by every client. Raise `WE001..WE007` SQLSTATEs for
   business errors.
4. **Money** is `numeric(14,3)`; totals are computed by triggers from line rows; issued
   documents are immutable (triggers reject changes).
5. **Time** is `timestamptz` (UTC); periods are `tstzrange` `[start, end)`; display in Africa/Tunis.
6. After schema changes: `node scripts/db/reset.mjs`, run the SQL tests, `node scripts/db/gen-types.mjs`,
   `node scripts/db/schema-doc.mjs > docs/database/SCHEMA.md`.

## Test harness

```bash
pnpm db:test:up                      # postgres:16-alpine in Docker on :54339
pnpm db:test:reset                   # drop/create wiievent_test, shim, migrations, seed
pnpm --filter @wiievent/admin test:db
# isolated database for a feature branch:
TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54339/wiievent_mybranch node scripts/db/reset.mjs
```

Tests impersonate users exactly like PostgREST (`set local role authenticated` +
`request.jwt.claims`), so RLS and `auth.uid()` behave as in production.
