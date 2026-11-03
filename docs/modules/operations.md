# Operations module — workforce, suppliers & procurement, logistics & vehicles

Module name `operations`. Server code in `apps/admin/src/server/modules/operations/`:

| File | Purpose |
| --- | --- |
| `helpers.ts` | Pure helpers shared by services, pages and client components (tstzrange parsing, Tunis week maths, `datetime-local` ⇄ ISO, address formatting, expiry warnings, PO action matrix, WE005 message selection). Unit-tested. |
| `common.ts` | `must()` / `opsError()` (PostgREST error → `AppError`; exclusion violations and WE005 keep the database message), `searchTerm()`, `staffLookup()` (polymorphic staff ids → `staff_directory`). |
| `service-workforce.ts` | Employees, freelancers, skills, staff skills/rates/availability, assignments (`assign_staff`), timesheets (`approve_timesheets`), directory, weekly schedule, project/order picker targets. |
| `service-procurement.ts` | Suppliers (+ contacts, services, rate cards), purchase orders and lines, `transition_purchase_order`, `receive_purchase_order`, `create_purchase_order_from_requirement`. |
| `service-logistics.ts` | Deliveries (`plan_delivery`, `transition_delivery`), items, route stops, checklist, incidents, proof upload, calendar; vehicles and drivers. |
| `routes.ts` | All `defineRoute` definitions (registered through `all-routes.ts`). |
| `documents.tsx` | `PURCHASE_ORDER` and `DELIVERY_NOTE` PDF generators (registered through `all-generators.ts`). |

Validation: `packages/validation/src/{workforce,procurement,logistics}.ts`.
Shared UI: `apps/admin/src/components/operations/{ui,dialogs}.tsx` (`FormDialog`, `useOpsAction`, `PdfButton`, `WeekNav`, `ExpiryBadge`, `AssignStaffDialog`, `PlanDeliveryDialog`, `NewPurchaseOrderDialog`).

## Screens

| Path | Content |
| --- | --- |
| `/operations/staff?tab=employees\|freelancers\|skills\|schedule` | Employees and freelancers lists (search, filters, sort, pagination, create dialogs incl. login-profile link via `GET /api/v1/users`), skills catalogue CRUD, weekly crew schedule (assignments + leave per person, `?week=`), “Assign staff” dialog. |
| `/operations/staff/[employee\|freelancer]/[id]` | Details + edit, skills with level 1–5, rates history, availability CRUD, assignments (confirm / complete / cancel), timesheets (log, submit, approve single or bulk, reject with reason). |
| `/operations/suppliers` and `/[id]` | Supplier list (category / preferred / active), detail with contacts, services and rate cards CRUD, purchase orders, link to `/finance/bills?supplierId=`, “New purchase order”. |
| `/operations/procurement` and `/[id]` | PO list (status / supplier / project). Detail: header edit, line editor while DRAFT with rate-card prefill and a `computeLine` preview (stored totals come from the DB), Approve & send, Supplier confirmed, Receive goods (all or per line), Cancel, PDF, “Record supplier bill” → `/finance/bills/new?purchaseOrderId=`. |
| `/operations/logistics?view=list\|calendar` and `/[id]` | Deliveries list and week calendar (filters status / kind / vehicle / driver), “Plan delivery” dialog (opens pre-filled for `?orderId=` / `?projectId=`). Detail: transitions, edit (window / vehicle / driver locked after loading), items loaded/delivered toggles, route stops CRUD, checklist, incidents (report / resolve / reopen), proof upload (photo or signed note) and DELIVERY_NOTE PDF. |
| `/operations/vehicles?tab=vehicles\|drivers` | Vehicles CRUD with insurance/inspection expiry warnings; drivers (staff from `staff_directory`) with licence number, categories and expiry. |

All actions are hidden without the matching permission (`hasPermission`) and enforced again by the route (`permission`) and by RLS / the SQL functions.

## API (`/api/v1`)

Workforce — `workforce/employees` (GET, POST), `workforce/employees/{id}` (GET, PATCH), same for `workforce/freelancers`; `workforce/skills` (GET, POST), `workforce/skills/{code}` (PATCH, DELETE); `workforce/staff/{type}/{id}` (GET profile), `…/skills` (POST upsert), `…/skills/{code}` (DELETE), `…/rates` (GET, POST), `…/rates/{childId}` (PATCH, DELETE), `…/availability` (GET, POST), `…/availability/{childId}` (PATCH, DELETE); `workforce/assignments` (GET, POST → `assign_staff`), `workforce/assignments/{id}` (GET, PATCH); `workforce/timesheets` (GET, POST), `workforce/timesheets/{id}` (PATCH: edit / submit / reject — rejecting needs `workforce.timesheets.approve`), `workforce/timesheets/approve` (POST → `approve_timesheets`); `workforce/directory`; `workforce/schedule?from&to`.

Suppliers — `suppliers` (GET, POST), `suppliers/{id}` (GET, PATCH), `suppliers/{id}/contacts|services|rate-cards` (POST; rate-cards also GET) and `/{childId}` (PATCH, DELETE), `suppliers/{id}/purchase-orders` (GET).

Procurement — `procurement/orders` (GET, POST; `requirementId` builds the PO with `create_purchase_order_from_requirement`), `procurement/orders/{id}` (GET, PATCH), `…/items` (POST), `…/items/{childId}` (PATCH, DELETE), `…/transition` (POST `SENT|CONFIRMED|RECEIVED|CANCELLED`), `…/receive` (POST `{ lines?: [{ itemId, receivedQuantity }] }`), `…/pdf` (GET signed URL).

Logistics — `logistics/deliveries` (GET, POST → `plan_delivery`), `logistics/deliveries/{id}` (GET, PATCH), `…/items/{childId}` (PATCH), `…/routes` (POST), `…/routes/{childId}` (PATCH, DELETE), `…/checklist/{childId}` (PATCH), `…/incidents` (POST), `…/incidents/{childId}` (PATCH), `…/transition` (POST → `transition_delivery`), `…/proof` (POST multipart `file` + `kind=PHOTO|SIGNATURE` → private `documents` bucket under `delivery_proof/<id>/`; GET → signed URLs), `…/pdf` (GET signed URL); `logistics/calendar?from&to`; `logistics/vehicles` (GET, POST), `logistics/vehicles/{id}` (GET, PATCH, DELETE); `logistics/drivers` (GET, POST), `logistics/drivers/{id}` (PATCH, DELETE).

Double-booking (`WE005`, exclusion violations on PATCH) is returned as `409 STAFF_DOUBLE_BOOKED` with the database's own message (staff vs vehicle/driver) in `message` and `details.message`.

## Database

Uses `assign_staff`, `approve_timesheets`, `create_purchase_order_from_requirement`, `transition_purchase_order`, `plan_delivery`, `transition_delivery`, `register_document`, the `staff_directory` view and the cost triggers (timesheets, deliveries) of migration 0012.

Migration `20261103000019_operations.sql` (additive):

- **Fix** `app.guard_po_items()`: it raised `WE004` for every update of a non-draft PO line whose `received_quantity` did not change. Because `transition_purchase_order(…,'RECEIVED')` updates *all* lines, an order with a line already fully received (partial receipt first) could never reach `RECEIVED`. The guard now freezes only the commercial columns once the order is CONFIRMED / PARTIALLY_RECEIVED / RECEIVED. Covered by a regression test.
- **New** `public.receive_purchase_order(p_id, p_lines jsonb)`: atomic goods receipt per line (0 ≤ received ≤ ordered), moves CONFIRMED → PARTIALLY_RECEIVED, or to RECEIVED (via `transition_purchase_order`, fulfilling the event requirement) when every line is complete. Requires `procurement.orders.write`.

## Tests

- `apps/admin/tests/db/operations.test.ts` — assign_staff overlap / adjacency / cancellation and unavailability (WE005), permission denial (WE006); timesheet approval → assignment `actual_cost`, `project_cost_allocations` (TIMESHEET) and project `actual_cost`, approved timesheets frozen; PO lifecycle (requirement → DRAFT lines → send (approve-only) → frozen lines → confirm → partial receipt → RECEIVED → requirement FULFILLED) incl. the 0019 regression; plan_delivery vehicle and driver double booking and release on cancel; delivery state machine and TRANSPORT cost allocation; RLS (logistics manager reads but cannot edit employees, cannot see POs; technician cannot create suppliers).
- `apps/admin/tests/unit/operations.test.ts` — helpers and schema rules.

## Known gaps

- No staff-requirement picker in the “Assign staff” dialog (the API accepts `staffRequirementId`; the event project screen is the natural place for it).
- Delivery item asset tags can be set through the API (`assetId`) but the UI has no asset picker; items come from `plan_delivery`.
- Proof files are not deletable from the UI (storage delete is restricted to `system.settings.write` by the bucket policy).
- Supplier bill pages belong to Finance; this module only links to them.
