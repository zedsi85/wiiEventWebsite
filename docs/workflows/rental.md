# Rental workflow

Statuses: `DRAFT → PENDING_APPROVAL → PENDING_PAYMENT → CONFIRMED → PREPARING → DISPATCHED → ACTIVE → RETURN_PENDING → COMPLETED` (+ `CANCELLED` until dispatch).

| Step | Actor | Database function / table | Notes |
| --- | --- | --- | --- |
| 1. Request | website visitor or staff | `submit_rental_request(jsonb)` → `rental_requests` + `rental_request_items` + `leads` | Prices snapshotted from the catalog (`price_rental_line`), availability flagged per line, idempotent on `idempotencyKey`, acknowledgement e-mail (Inngest `rental/request.received`). |
| 2. Identify customer | sales | `identify_request_customer(request, customer?)` | Matches by e-mail or creates the customer + primary contact. |
| 3. Check availability | sales | `check_availability_many(items)` | Peak concurrent commitments vs owned units in the default warehouse. |
| 4. Quotation | sales | `create_quotation_from_request(request)` → `rental_quotations(+items)` | Re-priced from the catalog with the customer type's price rules; default VAT; deposit = Σ deposit_amount × qty. Lines editable while `DRAFT`; `reprice_quotation` after date changes. |
| 5. Send | sales | `send_rental_quotation(id, email)` | Freezes lines (`SENT`). PDF generated (`QUOTATION`) and e-mailed. `revise_quotation` creates version n+1 and marks the old one `SUPERSEDED`. |
| 6. Acceptance | sales | `record_quotation_acceptance(id, name, method)` | Explicit human action; lead → `WON`. |
| 7. Order | sales | `create_order_from_quotation(id)` → `rental_orders(+items)`, `rental_deposits` | `PENDING_PAYMENT` when a deposit is due, otherwise `DRAFT`. Deposit receipt: `record_payment({rentalDepositId})` → deposit `HELD`. |
| 8. Confirm & reserve | rental manager | `confirm_rental_order(id)` | Atomic: one `inventory_reservations` row per bulk line, one per unit for serialized lines; fails as a whole with `INSUFFICIENT_STOCK` (409). Lines frozen afterwards. |
| 9. Pick list | warehouse | `transition_rental_order(id,'PREPARING')` + `rental_pick_list(id)` | Opens an `equipment_checkouts` header; pick list JSON/PDF lists reservations, on-hand quantities and free serialized assets. |
| 10. Dispatch | warehouse | `checkout_reservation(reservation, qty?, asset?)` per line, then `transition_rental_order(id,'DISPATCHED')` | Creates allocations + `CHECKOUT` movements; balances decrease; assets `CHECKED_OUT`. Optional delivery: `plan_delivery('DELIVERY', window, order)`. |
| 11. Active | — | `transition_rental_order(id,'ACTIVE')` | Equipment with the customer; `return_due_at` = `ends_at`. |
| 12. Return | warehouse | `open_rental_return(order)` → `equipment_returns` + `rental_returns` | Late days computed vs due date. |
| 13. Inspection | warehouse | `return_allocation(allocation, return, ok, damaged, missing, …)` | Good units back on hand (`RETURN`), damaged → maintenance (`MAINTENANCE_OUT`), missing → `WRITE_OFF`; assets `DAMAGED`/`LOST`. |
| 14. Finalize | rental manager | `finalize_rental_return(return)` | Creates `rental_incidents` (damage, missing, late fee from `rental.policy`), sums charges. |
| 15. Final invoice | accounting | `create_invoice_from_rental_order(order,'FINAL')` → `issue_invoice` | Lines + chargeable incidents − previously issued deposit invoices; immutable once issued (credit notes for corrections). |
| 16. Payment & deposit | accounting | `record_payment({allocations})`, `settle_rental_deposit(deposit, retain, reason)` | Partial payments supported; retained part of the deposit recorded, remainder refunded as an `OUTBOUND` payment. |
| 17. Close | rental manager | `transition_rental_order(id,'COMPLETED')` | Requires every allocation returned; releases remaining reservations. |

Cancellation (`transition_rental_order(id,'CANCELLED', reason)`) releases reservations and cancels open allocations.

Notifications: new request → `rental.requests.read` holders; quotation sent/accepted; order confirmed → dispatch team; return in progress → return team; upcoming deliveries (daily job).
