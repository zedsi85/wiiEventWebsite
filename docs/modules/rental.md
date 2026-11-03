# Rental module

The rental flow runs from request to quotation, order, pick list, dispatch, return and incidents. Every workflow step calls the SQL function listed in `docs/workflows/rental.md`. Totals come from triggers, and the API sends money as decimal strings.

## Files

| Layer | Path |
| --- | --- |
| Schemas | `packages/validation/src/rental.ts` (`rental.*`) |
| Service | `apps/admin/src/server/modules/rental/service.ts` |
| Routes | `apps/admin/src/server/modules/rental/routes.ts` + `apps/admin/src/app/api/v1/{rentals,rental-quotations,rental-orders}/**/route.ts` |
| PDFs | `apps/admin/src/server/modules/rental/documents.tsx` (`QUOTATION`, `PICK_LIST`) |
| Pages | `apps/admin/src/app/(admin)/rental/{requests,quotations,orders,calendar,returns}/**` |
| Components | `apps/admin/src/components/rental/` (`utils.ts` pure helpers, `shared.tsx` pickers/dialog helpers, `filters.tsx`, `incident-dialogs.tsx`) |
| Migration | `supabase/migrations/20261103000017_rental.sql` (additive) |
| Tests | `apps/admin/tests/db/rental.test.ts`, `apps/admin/tests/unit/rental.test.ts` |

## Screens

- **`/rental/requests`**: a list with search, kind, status, assignee and period filters. The "New request" button records a request through `submit_rental_request` (source ADMIN by default) and can link an existing customer.
- **`/rental/requests/[id]`**:
  - Contact and customer block. "Identify customer" links a customer chosen from `/api/v1/customers/search`, or creates one through `identify_request_customer`.
  - Items with their snapshot prices, plus live availability from `check_availability_many`.
  - Actions: start review, decline (with a reason; the lead is marked LOST), and create quotation (`create_quotation_from_request`, then opens the quotation).
  - Assignment and internal notes.
- **`/rental/quotations`** and **`/rental/quotations/[id]`**:
  - Header edit while DRAFT. Changing the period calls `reprice_quotation` and recalculates the deposit unless the user sets one.
  - Line editor while DRAFT:
    - Equipment lines are priced by `price_rental_line`, and their catalog deposit is added to the quotation deposit.
    - Service and free lines can be added.
    - Lines can be edited (quantity, days, unit price, discount % or amount, VAT rate from `tax_rates`, optional flag) or deleted.
    - Totals are always re-read from the database. The client only shows a preview using `computeLine`.
  - Actions:
    - Reprice.
    - Send: `send_rental_quotation`, then the QUOTATION PDF is stored and `document_id` is set, then `queueEmail(templates.quotationSent)` with a 7-day signed URL.
    - Record acceptance, Reject, Revise (`revise_quotation`, opens v+1), Create order, Download PDF.
  - Version history and internal notes.
- **`/rental/orders`**: a list with status, warehouse, customer, period and "overdue returns" filters. Overdue rows are highlighted.
- **`/rental/orders/[id]`**:
  - Status stepper, and lines with reserved, dispatched and returned counters.
  - Actions by status:
    - Confirm & reserve. On `INSUFFICIENT_STOCK`, a dialog lists every short line, computed with `check_availability_many` excluding the order.
    - Prepare, Dispatch, Activate, Receive return, Complete, Cancel (reason required).
    - Invoice menu: DEPOSIT or FINAL via `create_invoice_from_rental_order`, which then navigates to `/finance/invoices/{id}`.
    - Pick list PDF.
  - Panels:
    - Pick list (`rental_pick_list`) with a check-out dialog for each reservation (quantity for bulk items, asset choice for serialized items) calling `checkout_reservation`.
    - Returns and inspection: `return_allocation` for each checked-out allocation (ok, damaged or missing, condition, description, repair estimate, charge), then Finalize (`finalize_rental_return`).
    - Incidents: create manually and resolve.
    - Deposit: record a receipt via `record_payment` with `rentalDepositId`, and settle via `settle_rental_deposit`.
    - Invoices.
    - Profitability (`rental_order_profitability`). Only shown to users with finance read access.
    - Deliveries, with a "Plan delivery" link to `/operations/logistics?orderId=…`.
    - Notes.
- **`/rental/calendar`**: month and week grids of orders by period (Tunis days, coloured by status) with a warehouse filter. "Equipment availability" overlays `availability_calendar` for each day, both on the grid and as a strip.
- **`/rental/returns`**: two tabs.
  - **Returns** (`rental_returns`): status, late days, late fee, damage and missing charges, with a late-only filter.
  - **Incidents** (`rental_incidents`): type, severity and state filters, and a resolve dialog.

## API (`/api/v1`)

| Method | Path | Function / table | Permission |
| --- | --- | --- | --- |
| GET/POST | `/rentals/requests` | list / `submit_rental_request` | rental.requests.read / write |
| GET/PATCH | `/rentals/requests/{id}` | + `check_availability_many` / assign, notes, status NEW→REVIEWING | rental.requests.read / write |
| POST | `/rentals/requests/{id}/identify-customer` | `identify_request_customer` | rental.requests.write |
| POST | `/rentals/requests/{id}/quotation` | `create_quotation_from_request` | rental.quotations.write |
| POST | `/rentals/requests/{id}/decline` | guarded update + lead LOST | rental.requests.write |
| GET | `/rentals/equipment-search`, `/rentals/availability-calendar`, `/rentals/assignable-users` | lookups | see routes.ts |
| GET | `/rental-quotations` | list | rental.quotations.read |
| GET/PATCH | `/rental-quotations/{id}` | header (DRAFT only, internal notes always) | rental.quotations.read / write |
| POST | `/rental-quotations/{id}/items` | `price_rental_line` + insert | rental.quotations.write |
| PATCH/DELETE | `/rental-quotations/{id}/items/{itemId}` | update / delete (trigger-guarded) | rental.quotations.write |
| POST | `/rental-quotations/{id}/reprice` | `reprice_quotation` + deposit | rental.quotations.write |
| POST | `/rental-quotations/{id}/send` | `send_rental_quotation` + PDF + e-mail | rental.quotations.send |
| POST | `/rental-quotations/{id}/accept` / `reject` | `record_quotation_acceptance` / `reject_quotation` | rental.quotations.send |
| POST | `/rental-quotations/{id}/revise` | `revise_quotation` | rental.quotations.write |
| POST | `/rental-quotations/{id}/order` | `create_order_from_quotation` | rental.orders.write |
| GET | `/rental-quotations/{id}/pdf` | signed URL (regenerated for drafts) | rental.quotations.read |
| GET | `/rental-orders`, `/rental-orders/calendar?from&to` | list / calendar | rental.orders.read |
| GET/PATCH | `/rental-orders/{id}` | detail / notes only | rental.orders.read / write |
| POST | `/rental-orders/{id}/confirm` | `confirm_rental_order` | rental.orders.confirm |
| POST | `/rental-orders/{id}/transition` | `transition_rental_order` | any of write/dispatch/return/cancel (SQL re-checks) |
| GET | `/rental-orders/{id}/pick-list`, `/pick-list/pdf` | `rental_pick_list` / PICK_LIST PDF | rental.orders.read / dispatch |
| POST | `/rental-orders/{id}/checkout` | `checkout_reservation` | rental.orders.dispatch |
| POST | `/rental-orders/{id}/returns` | `open_rental_return` | rental.orders.return |
| POST | `/rental-orders/{id}/returns/{returnId}/inspect` | `return_allocation` | rental.orders.return |
| POST | `/rental-orders/{id}/returns/{returnId}/finalize` | `finalize_rental_return` | rental.orders.return |
| POST/PATCH | `/rental-orders/{id}/incidents[/{incidentId}]` | insert / update, resolve | rental.incidents.write |
| POST | `/rental-orders/{id}/deposit/payment` | `record_payment({rentalDepositId})` | rental.deposits.write \| finance.payments.write |
| POST | `/rental-orders/{id}/deposit/settle` | `settle_rental_deposit` | rental.deposits.write \| finance.payments.write |
| POST | `/rental-orders/{id}/invoices` | `create_invoice_from_rental_order` | finance.invoices.write |
| GET | `/rental-orders/{id}/profitability` | `rental_order_profitability` | finance read or rental.orders.write |

## Decisions and guards

- **Migration 0017 (`rental_assignable_users()`)**: `profiles` RLS hides colleagues unless the user has `identity.users.read`. This function returns id, name and e-mail of active users who hold `rental.requests.write`, and only to callers with a rental read permission. The service calls it through an untyped RPC wrapper, so the generated types do not need regenerating. If they are regenerated, nothing breaks.
- **Decline**: there is no SQL workflow for declining a request. The service does a guarded update (allowed only from NEW, REVIEWING or QUOTED) and marks the lead LOST on a best-effort basis.
- **Finalize a return**: `finalize_rental_return` is not idempotent. The service only finalizes returns in RECEIVED; inspecting more equipment needs a new return.
- **Check-out**:
  - The order must be PREPARING.
  - The reservation must belong to the order. This is checked against `rental_pick_list`, which is security definer, so it also works for warehouse roles.
  - The checkout header of the pick list is reused.
- **Document pointers** (`document_id`, `pick_list_document_id`) are written with the service client when one is available. Warehouse managers generate pick lists without `rental.orders.write`; the route has already authorised them.
- **Deposit on quotations**:
  - Adding an equipment line adds the catalog deposit × quantity.
  - Reprice, and any period change without an explicit deposit, recomputes Σ catalog deposit × quantity.
  - The user can override the deposit in the header.
- **INSUFFICIENT_STOCK**: the details returned are `{ message, hint, lines: [{ equipmentId, name, requested, available }] }`.

## Tests

```bash
export TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54339/wiievent_rental
node scripts/db/reset.mjs
SKIP_DB_RESET=1 pnpm --filter @wiievent/admin exec vitest run --config vitest.db.config.mts tests/db/rental   # 10 tests
pnpm --filter @wiievent/admin exec vitest run tests/unit/rental                                            # 11 tests
```

The database tests run the same SQL as the service, under the role that uses each screen (sales, rental manager, warehouse manager):

- Request, then identifying (creating) the customer, availability, and assignment through the directory.
- Quotation line editing: trigger totals, optional lines excluded, delete, period change and reprice. After sending, lines are immutable (WE004).
- Acceptance, order, deposit payment, confirm (one reservation per serialized unit).
- Pick list, then checkout binding LED panel assets, dispatch, activate.
- Return inspection (damaged asset, missing chair), finalize (DAMAGE and MISSING_ITEM incidents), manual incident and resolve, final invoice marking incidents as invoiced, complete, profitability.
- INSUFFICIENT_STOCK stays atomic and returns its hint.
- RLS: a technician cannot create quotations or lines and cannot read quotations, but can read orders. Sales cannot confirm or record incidents. A user without rental permissions is refused the directory.

## Gaps / follow-ups

- No PostgREST in the test harness, so service functions are covered at the SQL level, not through HTTP.
- `plan_delivery` is left to the operations/logistics screen, reached via the link on the order.
- Quotation expiry (SENT → EXPIRED) has no job; overdue `valid_until` dates are highlighted in red in the quotation list.
- Requests cannot be edited after submission (contact, period, items). Corrections are made on the quotation.
