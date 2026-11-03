# Event production module (`events`)

Briefs → projects → proposals → budgets → planning → requirements → execution → closure.
Workflow walkthrough: `docs/workflows/events.md`. Schema: `supabase/migrations/20261103000008_events.sql` (+ `…18_events.sql`).

## Files

| Layer | Path |
| --- | --- |
| Validation | `packages/validation/src/events.ts` (`events.*` schemas + enum lists) |
| Service | `apps/admin/src/server/modules/events/service.ts` |
| Routes | `apps/admin/src/server/modules/events/routes.ts` (re-exported by `src/app/api/v1/{events,event-proposals,event-budgets,production,tasks}/**/route.ts`) |
| PDF | `apps/admin/src/server/modules/events/documents.tsx` — `PROPOSAL` generator |
| Shared UI | `apps/admin/src/components/events/{lib.ts,ui.tsx,task-dialog.tsx}` |
| Pages | `apps/admin/src/app/(admin)/events/**` |
| Migration | `supabase/migrations/20261103000018_events.sql` |
| Tests | `apps/admin/tests/db/events.test.ts`, `tests/unit/events.test.ts`, `tests/unit/events-pdf.test.ts` |

## Screens

| Path | What it does |
| --- | --- |
| `/events/leads` | EVENT_PRODUCTION leads (search, stage filter, sort) → `/customers/pipeline/{id}`; “New brief”. |
| `/events/briefs`, `/events/briefs/new`, `/events/briefs/[id]` | Brief list; internal brief form (`submit_event_brief`, source ADMIN, idempotency key, reference links); detail with every brief field, assign (`assign_event_brief`), convert (customer picker or create-from-brief, PM + sales owner → `create_project_from_brief`), decline with reason (`decline_event_brief`), internal notes. |
| `/events/projects` | List with status / PM / type / date-range filters, search, “New project”. `?customerId=` supported (linked from the customer page). |
| `/events/projects/[id]` | Header (KPIs: contract, estimated/actual cost, collected), status menu (allowed next states only, cancel/lost with reason; COMPLETED only with `events.projects.close`; APPROVED only through proposal approval), edit dialog. Tabs: **Overview** (details, contacts CRUD with emergency flag, internal/risk notes, activity log + notes), **Proposals**, **Budget** (versions, lines, variance, revise/approve), **Requirements** (equipment reserve all/selected with explicit INSUFFICIENT_STOCK alert, crew assign dialog from `staff_directory`, supplier PO dialog → `/operations/procurement/{id}`), **Planning** (milestone complete/reopen, add milestone, tasks CRUD + comments, status quick-change), **Documents** (multipart upload to bucket `documents`, signed URLs), **Finance** (`project_profitability`, invoices, deposit x % / final invoice → `/finance/invoices/{id}`). |
| `/events/proposals`, `/events/proposals/[id]` | List; builder with version selector, sections CRUD, items CRUD (category, equipment picker pre-filling price/internal cost, supplier, staff role, qty × duration, unit, unit cost/price, discount %/amount, tax rate, optional), live preview via `computeLine` (display only), totals from the version row (subtotal, discount, net, VAT, total, cost, profit, margin), terms (validity, payment terms, T&Cs, notes, version summary). Actions: Issue & send / re-send, New version, Record approval (dialog states that opening the PDF is not approval; `events.proposals.approve`), Reject (reason), PDF. |
| `/events/budgets` | All budgets (project, status, revenue, estimated, actual, variance, margin) → project Budget tab. |
| `/events/planning` | Task board by status across projects; filters project / assignee / category / due-before / search; “My tasks”; quick status change; new task. |
| `/events/calendar` | Month grid (Mon-first, Africa/Tunis days) with setup / event / dismantling shading, prev/next/today. |
| `/events/execution`, `/events/execution/[id]` | Projects in PRE_PRODUCTION → DISMANTLING with checklist progress and open incidents; mobile-first event-day screen: sticky header with “Call PM”, section pills, KPIs, now/next, timeline Start/Done/Skip, event-day tasks, checklist toggles (done_by/done_at), crew with call buttons, equipment status, deliveries, incidents (report / handling / resolve), emergency and key contacts. 48 px touch targets. |

## API (all under `/api/v1`)

- **Briefs** `events/briefs` GET POST · `{id}` GET PATCH · `{id}/assign|convert|decline` POST · `events/leads` GET
- **Projects** `events/projects` GET POST · `{id}` GET PATCH · `{id}/transition` POST · `{id}/activity` GET POST · `{id}/contacts` GET POST · `{id}/contacts/{childId}` PATCH DELETE · `{id}/documents` GET POST(multipart) · `{id}/documents/{childId}` DELETE · `{id}/profitability` GET · `{id}/invoices` GET POST · `{id}/requirements` GET · `{id}/requirements/equipment/reserve` POST · `{id}/requirements/staff/{reqId}/assign` POST · `{id}/requirements/supplier/{reqId}/purchase-order` POST · `{id}/budgets` POST (open draft revision) · `events/calendar?from&to` GET
- **Pickers** `events/people`, `events/equipment?q`, `events/suppliers`, `events/staff`, `events/tax-rates` GET
- **Proposals** `event-proposals` GET POST · `{id}` GET(`?versionId`) PATCH · `{id}/sections` POST · `{id}/sections/{childId}` PATCH DELETE · `{id}/items` POST · `{id}/items/{childId}` PATCH DELETE · `{id}/versions|send|approve|reject` POST · `{id}/pdf` GET (signed URL)
- **Budgets** `event-budgets` GET · `{id}` GET PATCH · `{id}/items/{childId}` PATCH · `{id}/approve` POST
- **Production** `production/milestones|timeline|checklists|incidents` GET(`?projectId`) POST · `{id}` PATCH (DELETE for milestones/timeline/checklists) · `production/checklists/{id}/items` POST · `…/items/{childId}` PATCH DELETE
- **Tasks** `tasks` GET POST · `{id}` PATCH DELETE · `{id}/comments` GET POST

Permissions: `events.briefs.*`, `events.projects.read|write|close`, `events.proposals.read|write|send|approve`, `events.budgets.*`, `events.tasks.*`, `events.execution.write`; cross-domain actions require `finance.invoices.write`, `workforce.assignments.write`, `procurement.orders.write`, `inventory.reservations.write`. Task PATCH is open to `events.tasks.read` because RLS lets assignees update their own tasks (others get 403).

## SQL functions used

`submit_event_brief`, `create_project_from_brief`, `transition_event_project`, `create_event_proposal`, `new_proposal_version`, `send_event_proposal`, `approve_event_proposal`, `reserve_project_equipment`, `assign_staff`, `create_purchase_order_from_requirement`, `create_invoice_from_event_project`, `project_profitability`, `register_document` (via `renderAndStore`), plus migration 0018:

- `assign_event_brief(brief, user)` — NEW → REVIEWING, lead owner/CONTACTED.
- `decline_event_brief(brief, reason)` — DECLINED, lead LOST (reason required).
- `reject_event_proposal(proposal, reason)` — SENT → REJECTED, project NEGOTIATION → PROPOSAL_PREPARATION, activity log.
- `revise_event_budget(project)` — copies the latest budget into an editable DRAFT version (idempotent).
- `approve_event_budget(budget)` — DRAFT → APPROVED, previous APPROVED → LOCKED, project `estimated_cost` follows.
- trigger `trg_estimate` on `event_budget_items` — recomputes `estimated_cost = quantity × estimated_unit_cost` and refuses estimate changes (WE004) on non-draft budgets; `actual_cost` stays writable for the cost roll-up.

## PDF

`PROPOSAL` — one stored document per proposal **version** (`entity_type = event_proposal_version`). Cover (customer, event dates/venue/guests), sections with qty × duration, unit price, discount, net (never costs or margins), optional items listed separately, totals, validity, payment terms, T&Cs, acceptance block. Issued versions reuse their stored PDF (`event_proposal_versions.document_id`); drafts are re-rendered (watermarked “Draft”). Sending e-mails a 7-day signed link with `templates.proposalSent` through `queueEmail`; PDF/e-mail failures are returned as `warnings` and never undo the issued state.

## Tests

- `tests/db/events.test.ts` (13): brief (all fields, matching customer), assign/decline, technician cannot submit; convert (idempotent), invalid transition; proposal sections/items with exact line + version totals/margin (optional excluded); send/issue, immutability (WE004 on insert/update/delete), PM cannot send; reject → project back to preparation, new version copy, re-send, versions SUPERSEDED/ISSUED; technician and PM cannot approve, approval creates budget/9 milestones/16 tasks/requirements/timeline, lead WON; budget freeze, revision recompute, approval locks previous; milestones, assignee-only task updates, comments; equipment reservation conflict (WE001) then success, technician denied; crew assignment + double booking (WE005), PO from requirement; execution by technician (checklists, timeline, incidents) but no project edit/transition; close needs `events.projects.close`, completion releases reservations; RLS for accountant; cancellation with reason cancels open tasks.
- `tests/unit/events.test.ts` (10) — range parsing, transition filtering, month grid, calendar phases across Tunis midnight, datetime-local ↔ ISO, grouping/progress/variance, schema rules.
- `tests/unit/events-pdf.test.ts` (2) — customer-facing line mapping and a full multi-section render to `%PDF`.

## Gaps / notes for the integrator

- Migration 0018 adds RPCs that are **not in the generated `Database` types** yet; the service calls them through a small untyped wrapper (`rpcUntyped`). Regenerate types after merging all migrations (`node scripts/db/gen-types.mjs`) and the wrapper can be replaced by `db.rpc`.
- Profile names (PM, assignees, authors) are resolved with the service client (`listPeople`), because `profiles` RLS only exposes other users to `identity.users.read`.
- Budget revisions: cost allocations recorded against the previous budget's items keep pointing at them (the locked version still shows those actuals; project-level `actual_cost` is unaffected).
- The proposal e-mail carries a signed link, not an attachment (`deliverEmail` does not forward attachments).
- Dismantling returns (`open_return`/`return_allocation`) and logistics planning (`plan_delivery`) are handled in the inventory/operations screens; the execution screen shows deliveries read-only.
- Not verified in a browser (no `next build`/dev run per the brief); verified by typecheck, SQL tests and PDF render test.
