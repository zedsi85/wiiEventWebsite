# Finance module

Invoices, credit notes, payments, expenses, supplier bills, rental deposits, profitability and
financial reports. TND amounts have 3 decimals (millimes); every stored total is computed by the
database (line triggers, workflow functions). TypeScript only previews (`computeLine`) and
aggregates for display (decimal.js).

## Files

| Area | Path |
|---|---|
| Validation | `packages/validation/src/finance.ts`, `analytics.ts` |
| Service | `apps/admin/src/server/modules/finance/{invoices,payments,expenses,bills,reports,shared,lookups}.ts` (re-exported by `service.ts`) |
| Routes | `apps/admin/src/server/modules/finance/routes.ts` + `apps/admin/src/app/api/v1/{invoices,credit-notes,payments,expenses,finance,analytics}/**/route.ts` |
| PDFs | `apps/admin/src/server/modules/finance/documents.tsx` (INVOICE, CREDIT_NOTE) |
| Pure helpers | `amount-in-words.ts` (French number → words, dinars + millimes), `csv.ts` (RFC 4180) |
| Pages | `apps/admin/src/app/(admin)/finance/**` |
| Shared UI | `apps/admin/src/components/finance/{controls,charts,record-payment-dialog}.tsx` |
| Migration | `supabase/migrations/20261103000020_finance.sql` |
| Tests | `apps/admin/tests/db/finance.test.ts`, `apps/admin/tests/unit/finance.test.ts` |

## Screens

- `/finance` — overview: date range (+ presets) and division filters; KPIs from `dashboard_kpis`
  (invoiced revenue by division, cash collected, costs, gross profit/margin, receivables incl.
  overdue, payables, net cash flow, utilization); monthly cash-flow chart (`cash_flow`); revenue by
  division chart; receivables aging (`receivables_aging`); payables aging; cost breakdown; top
  outstanding invoices; recent payments.
- `/finance/invoices` — list with status (incl. Open/Overdue)/kind/division/customer/issue-date
  filters, overdue highlight, filtered totals (issued, TTC, outstanding, overdue).
- `/finance/invoices/new` — tabs: from rental order (`create_invoice_from_rental_order`, kind),
  from event project (`create_invoice_from_event_project`, kind + deposit %), manual draft.
  Accepts `?rentalOrderId=`, `?eventProjectId=`, `?customerId=`.
- `/finance/invoices/[id]` — header, stats, line editor while DRAFT (description, equipment, qty,
  unit, unit price, discount %/amount, tax rate; live preview; totals from DB), read-only with an
  immutability note once issued. Actions: Edit (draft header / internal notes), Delete draft, Issue,
  Download/Preview PDF, Send by e-mail, Record payment (prefilled with balance), Allocate an
  unallocated payment, Credit note (full / selected lines / custom), Cancel (reason). Panels:
  payments, credit notes, details, frozen customer snapshot, links to order/project.
- `/finance/credit-notes/[id]` — lines editable while DRAFT, Issue, PDF, delete draft.
- `/finance/payments` — list (direction/method/status/account/customer/supplier/unallocated/date),
  "Record payment" dialog (direction, customer or supplier, amount, method, account, date,
  reference, allocations to open invoices or approved bills with auto-allocation, optional pending
  rental deposit). `/finance/payments/[id]` — allocations, ledger entry, cancel with reason.
- `/finance/expenses` — list (status/category/project/order/date) with row menu: edit, submit,
  withdraw, approve, reject (reason), mark paid (account), upload/replace/view receipt, delete.
  Create/edit dialog (category, description, net, VAT % helper/amount, date, supplier, overhead /
  project (+ budget item) / order, receipt upload). Expense categories CRUD panel.
- `/finance/bills` — list (status incl. Open/Overdue, supplier, project, due range).
  `/finance/bills/new` (manual or `?purchaseOrderId=` prefill + warning when the PO already has
  bills). `/finance/bills/[id]` — edit, approve, reopen, cancel, record payment, upload/view scan,
  payments list.
- `/finance/deposits` — rental deposits with history, settle dialog (`settle_rental_deposit`),
  record a pending deposit receipt; linked from Payments (not in the sidebar).
- `/finance/profitability` — event projects / rental orders tabs, status/customer/date filters,
  totals, CSV export.
- `/finance/reports` — revenue by month & division, cash flow, receivables aging, payables aging,
  VAT summary, equipment utilization; each with CSV. `/finance/reports/settings` — financial
  accounts and tax rates CRUD (`finance.accounts.write`).

## API

`/api/v1/invoices` GET, POST · `/{id}` GET, PATCH, DELETE (draft) · `/{id}/items` POST ·
`/{id}/items/{itemId}` PATCH, DELETE · `/{id}/issue|cancel|send|credit-notes` POST · `/{id}/pdf` GET

`/api/v1/credit-notes` GET · `/{id}` GET, DELETE (draft) · `/{id}/items` POST ·
`/{id}/items/{itemId}` PATCH, DELETE · `/{id}/issue` POST · `/{id}/pdf` GET

`/api/v1/payments` GET, POST (`record_payment`) · `/open-items` GET · `/{id}` GET ·
`/{id}/allocate` POST · `/{id}/cancel` POST

`/api/v1/expenses` GET, POST · `/{id}` GET, PATCH, DELETE · `/{id}/transition` POST ·
`/{id}/receipt` GET (signed URL), POST (multipart `file`) · `/categories` GET, POST ·
`/categories/{id}` PATCH, DELETE · `/budget-items?projectId=` GET

`/api/v1/finance/overview` · `/accounts` (CRUD) · `/tax-rates` (CRUD) · `/deposits` GET,
`/deposits/{id}/settle` POST · `/profitability?type=projects|orders[&format=csv]` ·
`/reports/{revenue|cash-flow|receivables-aging|payables-aging|utilization|vat}[?format=csv]` ·
`/bills` GET, POST · `/bills/{id}` GET, PATCH · `/bills/{id}/approve|reopen|cancel|payments` POST ·
`/bills/{id}/document` GET, POST

`/api/v1/analytics/{kpis,cash-flow,receivables-aging,utilization}`

## SQL functions used

`create_invoice_from_rental_order`, `create_invoice_from_event_project`, `issue_invoice`,
`cancel_invoice`, `record_payment`, `allocate_payment`, `create_credit_note`, `issue_credit_note`,
`transition_expense`, `settle_rental_deposit`, `project_profitability`, `rental_order_profitability`,
`dashboard_kpis`, `cash_flow`, `receivables_aging`, `equipment_utilization`, `register_document`.

Added in `20261103000020_finance.sql`:

- `app.apply_payment_allocation()` (replaced): **bug fix** — deleting a supplier-bill allocation
  (e.g. by cancelling an outbound payment) inserted a 0-amount `supplier_payments` row and failed
  the `amount > 0` check. Now inserts/updates/deletes the matching `supplier_payments` row. It also
  rejects allocations from cancelled/failed payments, inbound payments on bills, outbound payments
  on invoices, and payments on bills that are not approved.
- `cancel_payment(id, reason)` — the only cancellation path (reason mandatory, stored in
  `metadata`); triggers reverse allocations and the ledger entry. Deposit payments are refused
  (they follow the deposit workflow).
- `transition_supplier_bill(id, status, reason)` — DRAFT/RECEIVED → APPROVED, APPROVED → RECEIVED
  (unpaid), → CANCELLED (unpaid). Trigger `app.guard_supplier_bill`: `total = net + tax`, amounts
  frozen once approved.
- `app.check_expense_transition` trigger — valid expense transitions only (e.g. no DRAFT → PAID).
- `payables_aging()`, `vat_summary(from, to)`, `project_profitability_list(...)`,
  `rental_order_profitability_list(...)` (security invoker: RLS applies).

## Rules added in `20261211000027_finance_rules.sql`

- **Issue date.** An invoice (and a credit note) is dated the day it is issued, Tunis date; `issue_invoice`
  overwrites whatever date the draft carried, so numbers and dates stay in the same order. A due date already
  past on the day of issue becomes issue date + default terms. The API refuses (422) an `issueDate` other than
  today and a past `dueDate` on create/edit; the forms no longer offer an issue date.
- **Customer credit.** A credit note never leaves a negative balance. When `paid + credited` would exceed the
  invoice total, `issue_credit_note` releases the excess from the invoice's payment allocations (latest first);
  the money stays on its payment as unallocated amount. Customer credit = confirmed inbound non-deposit payments,
  `amount − allocated_total − confirmed refunds` (`customer_credits(customer)`, `customer_credit_balance`).
  It is applied to another invoice with `allocate_payment` (invoice page → "Allocate payment") or paid back with
  `refund_customer_credit` (`POST /api/v1/payments/{id}/refund`, payment page → "Refund credit"): an OUTBOUND
  payment whose `metadata.refundOfPaymentId` points at the original payment. Cancelling the refund restores the
  credit; a payment with a confirmed refund cannot be cancelled first; refunded money cannot be allocated.
  A retained rental deposit applied to the invoice is never released: the credit note is refused beyond it.
  Read: `GET /api/v1/finance/customer-credits?customerId=`, `creditBalance` in `GET /api/v1/payments/open-items`,
  "Unallocated" filter of the payments list, `<CustomerCreditPanel customerId>` (`components/finance/customer-credit.tsx`).
- **Equipment utilization** (`equipment_utilization`) is SECURITY DEFINER and answers users holding
  `finance.overview.read`, `analytics.dashboard.read`, `catalog.equipment.read` or `inventory.stock.read`;
  finance roles get the report and the overview KPI without reading the catalog tables.
- **Expense budget line.** The picker (`GET /api/v1/expenses/budget-items`) returns id / description / category
  of the lines of the project's APPROVED budget only (read with the service role, the route requires
  `finance.expenses.write`); a newly chosen line of a draft or locked budget is refused (422).

## PDFs

INVOICE: company identity (`company.identity`, incl. matricule fiscal), customer snapshot (live
customer data for drafts, marked "Document provisoire"), number/dates/order/project, French line
table (P.U. HT, remise, TVA, total HT; deposit lines appear negative), totals HT/remises/TVA per
rate/TTC, paid/credited/reste à payer, "Arrêtée la présente facture à la somme de …" via
`amountInWordsSentence`, payment terms, bank details of the default account (falls back to any
bank account with an IBAN). The document is versioned through `register_document` and its id
stored in `invoices.document_id`; a new version is rendered when the invoice number changed
(draft → issued), for drafts, or on `?regenerate=true`.

CREDIT_NOTE ("Avoir"): references the invoice number/date and reason, lines, totals, amount in words.

E-mail: `templates.invoiceIssued` + a 7-day signed link, queued through `queueEmail`
(`email_logs`). Recipients: explicit list, else invoice contact, else contacts flagged
"receives invoices", else the customer e-mail.

## Tests

- `tests/db/finance.test.ts` (13 tests): draft line editing → issue → immutability → partial/full
  payments + ledger; over-allocation and wrong-direction allocations rejected; late allocation and
  payment cancellation (reverses allocation and ledger); credit note reduces the balance and cannot
  exceed the invoice; expense approval → cost allocation + actual cost, invalid transitions,
  paid → ledger; supplier bill total/approval/payment → PAID and cancellation reopens it; deposit
  receipt and settlement; VAT summary and profitability lists; RLS (accountant cannot cancel an
  issued invoice, technician sees no invoices/payments/credit notes, only `finance.accounts.write`
  manages accounts/tax rates, issue requires `finance.invoices.issue`).
- `tests/unit/finance.test.ts` (54 tests): French amount in words (et-un, soixante-et-onze,
  quatre-vingts, cents/cent mille, millions de dinars, millimes, rounding, negatives) and CSV
  serialisation.

## Gaps / notes

- Timbre fiscal (stamp duty) and withholding tax (retenue à la source) are not modelled; the VAT
  summary is indicative.
- Account balances (opening balance + ledger) are not shown yet; the ledger is visible per payment.
- Deposit receipts cannot be cancelled through `cancel_payment`; a wrongly recorded deposit must be
  corrected by settling/refunding it.
- Deleting a draft invoice created from a rental order resets the incident `invoiced` flags only if
  the user also has `rental.incidents.write` (best effort, RLS).
- No credit-note list page (credit notes are reached from their invoice; `GET /api/v1/credit-notes`
  exists).
- PDFs and e-mail require the service-role key (storage upload, `email_logs`) as everywhere else.
