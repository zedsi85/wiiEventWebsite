# Event production workflow

Statuses: `LEAD → BRIEFING → CONCEPT_DEVELOPMENT → PROPOSAL_PREPARATION → NEGOTIATION → APPROVED → PRE_PRODUCTION → PRODUCTION → EVENT_LIVE → DISMANTLING → FINANCIAL_CLOSURE → COMPLETED` (+ `CANCELLED`, `LOST` before production).

| Step | Actor | Database function / table | Notes |
| --- | --- | --- | --- |
| 1. Inquiry | website visitor or staff | `submit_event_brief(jsonb)` → `event_briefs` + `leads` | All brief fields of the brief form (type, dates, venue, attendees, objectives, creative/technical/sound/lighting/LED/stage/furniture/catering/entertainment requirements, budget, references). Idempotent; acknowledgement e-mail. |
| 2. Lead & owner | sales | `leads` (owner_id), `create_project_from_brief(brief, customer?, pm?, sales?)` | Creates/links the customer, the project (`BRIEFING`), marks the brief `CONVERTED`, lead `QUALIFIED`. |
| 3. Concept | event manager | `transition_event_project(id,'CONCEPT_DEVELOPMENT')`, `event_project_documents` | Mood boards, references, venue visits. |
| 4. Proposal | sales / event manager | `create_event_proposal(project, title)` → `event_proposals` + `event_proposal_versions` v1 | Sections (`event_proposal_sections`) and items (`event_proposal_items`: category, qty × duration, unit cost, unit price, discount, VAT). Triggers compute gross/discount/net/tax/total, total cost, margin and version totals. Lead → `PROPOSAL`. |
| 5. Send | sales | `send_event_proposal(proposal, email)` | Version `ISSUED` (frozen), proposal `SENT`, project `NEGOTIATION`, PDF (`PROPOSAL`) e-mailed. `new_proposal_version` copies the issued version into an editable draft. |
| 6. Approval | authorised user (`events.proposals.approve`) | `approve_event_proposal(proposal, name, method, notes, pm?)` | Explicit — opening the PDF never approves. Sets contract value, creates the **budget** (equipment lines costed with the internal cost policy), 9 **milestones**, ~16 **tasks**, installation/technical/dismantling **checklists**, the event-day **timeline**, and **requirements** for equipment, staff and suppliers. Project `APPROVED`, lead `WON`. |
| 7. Equipment | project manager | `reserve_project_equipment(project, ids?)` | `CONFIRMED` reservations through the shared inventory engine (setup → dismantling window); conflicts with rentals raise `INSUFFICIENT_STOCK`. Internal cost → `project_cost_allocations` (never an expense). |
| 8. Crew | project manager | `assign_staff(type, staff, period, role, project, …)` | Exclusion constraint prevents overlapping assignments (`STAFF_DOUBLE_BOOKED`); unavailability respected; requirement `FULFILLED` when headcount reached. |
| 9. Suppliers | project manager | `create_purchase_order_from_requirement(req, supplier)` → `transition_purchase_order` | PO lines carry the budget item link; `RECEIVED` fulfils the requirement. |
| 10. Logistics | logistics | `plan_delivery('DELIVERY', window, null, project, vehicle, driver)` | Items from equipment requirements; vehicle/driver exclusion constraints; standard loading/handover checklist. |
| 11. Pre-production → production | project manager | `transition_event_project` | Tasks and milestones tracked on the planning board; daily digest for deadlines. |
| 12. Event day | crew (mobile) | `event_timeline_entries`, `event_checklist_items`, `event_incidents`, `staff_assignments`, `deliveries`, `event_project_contacts(is_emergency)` | The execution screen edits these directly (permission `events.execution.write`; assignees may update their own tasks). |
| 13. Dismantling | crew | checkout/return functions on the project reservations | Same inventory functions as rentals (`open_return`, `return_allocation`). |
| 14. Closure | finance | `supplier_bills` (approved), `expenses` (approved/paid), `staff_timesheets` (approved), `create_invoice_from_event_project(project,'DEPOSIT'|'FINAL', pct)` → `issue_invoice`, `record_payment` | Every approved cost becomes a `project_cost_allocations` row; `project_profitability(project)` returns invoiced, collected, outstanding, estimated vs actual cost, profit and margin. |
| 15. Complete | event manager (`events.projects.close`) | `transition_event_project(id,'COMPLETED')` | Releases any remaining reservations. |

Cancellation/lost (`transition_event_project(id,'CANCELLED'|'LOST', reason)`) releases reservations, cancels open tasks and requirements, and marks the lead `LOST`.
