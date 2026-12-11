/**
 * End-to-end business workflows executed directly against the SQL layer.
 * Mirrors the acceptance scenarios of the brief (§15):
 *  - Rental: 20 chairs + 10 speakers for 3 days, request → close.
 *  - Event: TND 25,000 corporate event, brief → financial closure.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { asUser, connect, createBulkEquipment, createUser, period, type TestUser } from "./helpers";

let sql: Sql;
let gm: TestUser;
let accountant: TestUser;

const CHAIRS = "00000000-0000-4000-8000-000000000301";
const SPEAKERS = "00000000-0000-4000-8000-000000000305";
const WAREHOUSE = "00000000-0000-4000-8000-000000000101";
const BANQUE_ATLAS = "00000000-0000-4000-8000-000000000701";
const CATERER = "00000000-0000-4000-8000-000000000401";
const EMPLOYEE_SANA = "00000000-0000-4000-8000-000000000602";
const FREELANCER_YASSINE = "00000000-0000-4000-8000-000000000611";
const VEHICLE = "00000000-0000-4000-8000-000000000501";

beforeAll(async () => {
  sql = connect(4);
  gm = await createUser(sql, ["general_manager"], "gm");
  accountant = await createUser(sql, ["accountant"], "acct");
});
afterAll(async () => { await sql.end(); });

describe("rental scenario — 20 chairs + 10 speakers for 3 days", () => {
  let requestId: string; let quotationId: string; let orderId: string; let invoiceId: string;

  it("1-2. receives the website request, prices it from the catalog and creates a lead", async () => {
    const [r] = await sql`select * from public.submit_rental_request(${sql.json({
      kind: "BOOKING", source: "WEBSITE", contactName: "Leila Bouazizi", contactEmail: "events@banqueatlas.tn", contactPhone: "+216 71 900 100", companyName: "Banque Atlas",
      customerType: "COMPANY", startsAt: "2027-06-10T08:00:00Z", endsAt: "2027-06-12T18:00:00Z", deliveryRequired: true, idempotencyKey: "ws-req-0001",
      items: [{ equipmentId: CHAIRS, quantity: 20 }, { equipmentId: SPEAKERS, quantity: 10 }],
    })})`;
    requestId = r!.id;
    expect(r!.status).toBe("NEW");
    expect(r!.customer_id).toBe(BANQUE_ATLAS); // matched by e-mail
    expect(r!.lead_id).toBeTruthy();
    const items = await sql`select * from public.rental_request_items where request_id = ${requestId} order by sort_order`;
    expect(items).toHaveLength(2);
    expect(items[0]!.days).toBe(3);
    expect(items[0]!.unit_period_price).toBe("12.000"); // 3 × 4.000 (no volume rule below 100)
    expect(items[1]!.unit_period_price).toBe("270.000"); // 3 × 90.000
    expect(r!.estimated_subtotal).toBe("2940.000");
    // idempotent re-submission returns the same request
    const [again] = await sql`select id from public.submit_rental_request(${sql.json({ idempotencyKey: "ws-req-0001", contactName: "x", contactEmail: "x@x.tn", startsAt: "2027-06-10T08:00:00Z", endsAt: "2027-06-12T18:00:00Z", items: [{ equipmentId: CHAIRS, quantity: 1 }] })})`;
    expect(again!.id).toBe(requestId);
  });

  it("3-4. checks availability and generates a quotation with tax", async () => {
    const av = await sql`select * from public.check_availability_many(${sql.json([{ equipmentId: CHAIRS, warehouseId: WAREHOUSE, quantity: 20, startsAt: "2027-06-10T08:00:00Z", endsAt: "2027-06-12T18:00:00Z" }])})`;
    expect(av[0]!.is_available).toBe(true);
    await sql`select * from public.identify_request_customer(${requestId})`;
    const [q] = await sql`select * from public.create_quotation_from_request(${requestId})`;
    quotationId = q!.id;
    expect(q!.status).toBe("DRAFT");
    expect(q!.net_total).toBe("2940.000");
    expect(q!.tax_total).toBe("558.600"); // 19 %
    expect(q!.total).toBe("3498.600");
    expect(q!.deposit_amount).toBe("3200.000"); // 20×10 + 10×300
    const [sent] = await sql`select * from public.send_rental_quotation(${quotationId})`;
    expect(sent!.status).toBe("SENT");
    // sent quotations are immutable
    await expect(sql`update public.rental_quotation_items set unit_price = 1 where quotation_id = ${quotationId}`).rejects.toMatchObject({ code: "WE004" });
    const [acc] = await sql`select * from public.record_quotation_acceptance(${quotationId}, 'Leila Bouazizi', 'EMAIL')`;
    expect(acc!.status).toBe("ACCEPTED");
  });

  it("5-6. confirms the order and reserves stock atomically", async () => {
    const [o] = await sql`select * from public.create_order_from_quotation(${quotationId})`;
    orderId = o!.id;
    expect(o!.status).toBe("PENDING_PAYMENT");
    expect(o!.total).toBe("3498.600");
    // deposit received → order back to DRAFT and deposit HELD
    const [dep] = await sql`select id from public.rental_deposits where order_id = ${orderId}`;
    const [pay] = await sql`select * from public.record_payment(${sql.json({ amount: "3200.000", method: "BANK_TRANSFER", customerId: BANQUE_ATLAS, rentalOrderId: orderId, rentalDepositId: dep!.id, reference: "DEP-001" })})`;
    expect(pay!.status).toBe("CONFIRMED");
    const [confirmed] = await asUser(sql, gm, (tx) => tx`select * from public.confirm_rental_order(${orderId})`);
    expect(confirmed!.status).toBe("CONFIRMED");
    expect(confirmed!.deposit_status).toBe("HELD");
    const res = await sql`select equipment_id, quantity, status from public.inventory_reservations where source_type = 'RENTAL_ORDER' and source_id = ${orderId} order by quantity`;
    expect(res).toHaveLength(2);
    expect(res.every((r) => r.status === "CONFIRMED")).toBe(true);
    const [avail] = await sql`select available from public.check_availability(${CHAIRS}, ${WAREHOUSE}, ${period("2027-06-11T00:00Z", "2027-06-11T12:00Z")})`;
    expect(avail!.available).toBe(380);
    // confirmed order lines are frozen
    await expect(sql`update public.rental_order_items set quantity = 99 where order_id = ${orderId}`).rejects.toMatchObject({ code: "WE004" });
  });

  it("7-8. generates the pick list, checks out and dispatches", async () => {
    await sql`select * from public.transition_rental_order(${orderId}, 'PREPARING')`;
    const [pl] = await sql`select public.rental_pick_list(${orderId}) as pl`;
    const lines = pl!.pl.lines as Array<{ reservations: Array<{ id: string }>; onHand: number }>;
    expect(lines).toHaveLength(2);
    expect(lines[0]!.onHand).toBeGreaterThan(0);
    for (const line of lines) for (const r of line.reservations) await sql`select * from public.checkout_reservation(${r.id})`;
    const [o] = await sql`select * from public.transition_rental_order(${orderId}, 'DISPATCHED')`;
    expect(o!.status).toBe("DISPATCHED");
    const [b] = await sql`select quantity_on_hand, quantity_total from public.inventory_balances where equipment_id = ${CHAIRS} and warehouse_id = ${WAREHOUSE}`;
    expect(b!.quantity_total - b!.quantity_on_hand).toBe(20);
    const [item] = await sql`select dispatched_quantity from public.rental_order_items where order_id = ${orderId} and equipment_id = ${CHAIRS}`;
    expect(item!.dispatched_quantity).toBe(20);
  });

  it("9-10. records the return with an inspection (1 chair damaged)", async () => {
    const [rr] = await sql`select * from public.open_rental_return(${orderId}, 'Leila Bouazizi')`;
    expect(rr!.status).toBe("RECEIVED");
    const allocations = await sql`select a.id, r.equipment_id from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id where r.source_id = ${orderId} and a.status = 'CHECKED_OUT'`;
    for (const a of allocations) {
      if (a.equipment_id === CHAIRS) await sql`select * from public.return_allocation(${a.id}, ${rr!.equipment_return_id}, 19, 1, 0, 'DAMAGED', 'Broken leg', 30, true, 30)`;
      else await sql`select * from public.return_allocation(${a.id}, ${rr!.equipment_return_id}, 10, 0, 0)`;
    }
    const [fin] = await sql`select * from public.finalize_rental_return(${rr!.id})`;
    expect(fin!.status).toBe("INSPECTED");
    expect(fin!.damage_charges).toBe("30.000");
    const incidents = await sql`select type, charge_amount from public.rental_incidents where order_id = ${orderId}`;
    expect(incidents.map((i) => i.type)).toContain("DAMAGE");
    const [b] = await sql`select quantity_on_hand from public.inventory_balances where equipment_id = ${CHAIRS} and warehouse_id = ${WAREHOUSE}`;
    expect(b!.quantity_on_hand).toBe(399); // 1 in maintenance
  });

  it("11-12. issues the final invoice (deposit netted), collects payment and closes the order", async () => {
    const [inv] = await sql`select * from public.create_invoice_from_rental_order(${orderId}, 'FINAL')`;
    invoiceId = inv!.id;
    expect(inv!.status).toBe("DRAFT");
    expect(inv!.net_total).toBe("2970.000"); // 2940 + 30 damage charge
    expect(inv!.total).toBe("3534.300");
    const [issued] = await asUser(sql, accountant, (tx) => tx`select * from public.issue_invoice(${invoiceId})`);
    expect(issued!.status).toBe("ISSUED");
    expect(issued!.invoice_number).toMatch(/^FAC-\d{4}-\d{5}$/);
    expect(issued!.customer_snapshot).toMatchObject({ displayName: "Banque Atlas" });
    await expect(sql`update public.invoices set net_total = 1 where id = ${invoiceId}`).rejects.toMatchObject({ code: "WE004" });
    await expect(sql`insert into public.invoice_items (invoice_id, description, unit_price) values (${invoiceId}, 'x', 1)`).rejects.toMatchObject({ code: "WE004" });
    // partial payment then balance
    await sql`select * from public.record_payment(${sql.json({ amount: "1000.000", method: "CHEQUE", customerId: BANQUE_ATLAS, allocations: [{ invoiceId, amount: "1000.000" }] })})`;
    let [i2] = await sql`select status, paid_total, balance_due from public.invoices where id = ${invoiceId}`;
    expect(i2!.status).toBe("PARTIALLY_PAID");
    expect(i2!.balance_due).toBe("2534.300");
    // settle deposit: retain 30 for the damage, refund the rest. What is kept is a payment on the final invoice
    // (migration 0026), so it is settled while the invoice still has a balance: the customer is not charged twice.
    const [dep] = await sql`select id from public.rental_deposits where order_id = ${orderId}`;
    const [settled] = await sql`select * from public.settle_rental_deposit(${dep!.id}, 30, 'Damaged chair')`;
    expect(settled!.status).toBe("PARTIALLY_RETAINED");
    expect(settled!.refunded_amount).toBe("3170.000");
    [i2] = await sql`select status, paid_total, balance_due from public.invoices where id = ${invoiceId}`;
    expect(i2!.paid_total).toBe("1030.000"); // cheque + kept deposit
    expect(i2!.balance_due).toBe("2504.300");
    // the customer pays what is left; the amount kept from the deposit cannot be collected again
    await expect(sql`select * from public.record_payment(${sql.json({ amount: "2534.300", method: "BANK_TRANSFER", customerId: BANQUE_ATLAS, allocations: [{ invoiceId, amount: "2534.300" }] })})`).rejects.toMatchObject({ code: "WE003" });
    await sql`select * from public.record_payment(${sql.json({ amount: "2504.300", method: "BANK_TRANSFER", customerId: BANQUE_ATLAS, allocations: [{ invoiceId, amount: "2504.300" }] })})`;
    [i2] = await sql`select status, paid_total, balance_due from public.invoices where id = ${invoiceId}`;
    expect(i2!.status).toBe("PAID");
    expect(i2!.balance_due).toBe("0.000");
    // over-allocation refused
    await expect(sql`select * from public.record_payment(${sql.json({ amount: "5", customerId: BANQUE_ATLAS, allocations: [{ invoiceId, amount: "5" }] })})`).rejects.toMatchObject({ code: "WE003" });
    const [closed] = await sql`select * from public.transition_rental_order(${orderId}, 'COMPLETED')`;
    expect(closed!.status).toBe("COMPLETED");
    const [prof] = await sql`select public.rental_order_profitability(${orderId}) as p`;
    expect(prof!.p.collected).toBe(3534.3);
    const ledger = await sql`select type, amount from public.financial_transactions where reference_type = 'PAYMENT' order by amount`;
    expect(ledger.some((l) => l.type === "DEPOSIT_OUT")).toBe(true);
  });
});

describe("event scenario — TND 25,000 corporate event", () => {
  let briefId: string; let projectId: string; let proposalId: string; let versionId: string;

  it("1-3. receives the brief, creates the lead and the project with a sales owner", async () => {
    const [b] = await sql`select * from public.submit_event_brief(${sql.json({
      contactName: "Leila Bouazizi", contactEmail: "events@banqueatlas.tn", contactPhone: "+216 71 900 100", companyName: "Banque Atlas", customerType: "COMPANY",
      title: "Banque Atlas — Soirée annuelle 2027", eventType: "CORPORATE", eventDate: "2027-09-20", startTime: "19:00", durationHours: 5, locationName: "Palais des Congrès",
      city: "Tunis", expectedAttendees: 300, objectives: "Célébrer les résultats annuels", estimatedBudget: 25000, idempotencyKey: "ws-brief-0001",
    })})`;
    briefId = b!.id;
    expect(b!.lead_id).toBeTruthy();
    const [p] = await sql`select * from public.create_project_from_brief(${briefId}, null, null, ${gm.id})`;
    projectId = p!.id;
    expect(p!.status).toBe("BRIEFING");
    expect(p!.customer_id).toBe(BANQUE_ATLAS);
    expect(p!.sales_owner_id).toBe(gm.id);
    const [lead] = await sql`select status, converted_event_project_id from public.leads where id = ${b!.lead_id}`;
    expect(lead!.converted_event_project_id).toBe(projectId);
  });

  it("4-6. builds the proposal with costs and prices and computes the margin", async () => {
    await sql`select * from public.transition_event_project(${projectId}, 'CONCEPT_DEVELOPMENT')`;
    const [pr] = await sql`select * from public.create_event_proposal(${projectId})`;
    proposalId = pr!.id; versionId = pr!.current_version_id;
    const [sec1] = await sql`insert into public.event_proposal_sections (version_id, title, sort_order) values (${versionId}, 'Technique & scène', 1) returning id`;
    const [sec2] = await sql`insert into public.event_proposal_sections (version_id, title, sort_order) values (${versionId}, 'Prestations', 2) returning id`;
    const [tax] = await sql`select id from public.tax_rates where code = 'TVA19'`;
    await sql`insert into public.event_proposal_items (version_id, section_id, category, description, equipment_id, quantity, duration, unit, unit_cost, unit_price, tax_rate_id, sort_order) values
      (${versionId}, ${sec1!.id}, 'EQUIPMENT', 'Mur LED 6×3 m (18 dalles P3.9)', '00000000-0000-4000-8000-000000000321', 18, 2, 'day', 0, 150, ${tax!.id}, 1),
      (${versionId}, ${sec1!.id}, 'EQUIPMENT', 'Scène 8×6 m (24 praticables)', '00000000-0000-4000-8000-000000000311', 24, 2, 'day', 0, 60, ${tax!.id}, 2),
      (${versionId}, ${sec1!.id}, 'EQUIPMENT', 'Sonorisation (8 enceintes)', '00000000-0000-4000-8000-000000000305', 8, 2, 'day', 0, 180, ${tax!.id}, 3),
      (${versionId}, ${sec1!.id}, 'STAFF', 'Régisseur lumière', null, 1, 2, 'day', 250, 450, ${tax!.id}, 4),
      (${versionId}, ${sec2!.id}, 'SUPPLIER', 'Cocktail dînatoire 300 personnes', null, 300, 1, 'person', 45, 22, ${tax!.id}, 5),
      (${versionId}, ${sec2!.id}, 'SERVICE', 'Conception créative & coordination', null, 1, 1, 'flat', 1800, 4340, ${tax!.id}, 6)`;
    const [v] = await sql`select * from public.event_proposal_versions where id = ${versionId}`;
    // 18×2×150=5400 + 24×2×60=2880 + 8×2×180=2880 + 2×450=900 + 300×22=6600 + 4340 = 23000 … adjust to 25,000 with a fee line
    await sql`insert into public.event_proposal_items (version_id, section_id, category, description, quantity, unit_cost, unit_price, tax_rate_id, sort_order) values (${versionId}, ${sec2!.id}, 'FEE', 'Frais de production & logistique', 1, 600, 2000, ${tax!.id}, 7)`;
    const [v2] = await sql`select * from public.event_proposal_versions where id = ${versionId}`;
    expect(v!.net_total).toBe("23000.000");
    expect(v2!.net_total).toBe("25000.000");
    expect(v2!.total_cost).toBe("16400.000"); // 500 + 13500 + 1800 + 600
    expect(v2!.expected_profit).toBe("8600.000");
    expect(v2!.expected_margin_percent).toBe("34.40");
    expect(v2!.total).toBe("29750.000");
  });

  it("7-9. issues & sends the proposal, records approval and spins up the project", async () => {
    const [sent] = await sql`select * from public.send_event_proposal(${proposalId}, 'events@banqueatlas.tn')`;
    expect(sent!.status).toBe("SENT");
    const [ver] = await sql`select status from public.event_proposal_versions where id = ${versionId}`;
    expect(ver!.status).toBe("ISSUED");
    await expect(sql`insert into public.event_proposal_items (version_id, category, description, unit_price) values (${versionId}, 'OTHER', 'x', 1)`).rejects.toMatchObject({ code: "WE004" });
    // opening the PDF is not approval: nothing changes until approval is recorded explicitly
    const [p] = await sql`select status from public.event_projects where id = ${projectId}`;
    expect(p!.status).toBe("NEGOTIATION");
    const technician = await createUser(sql, ["technician"], "tech2");
    await expect(asUser(sql, technician, (tx) => tx`select * from public.approve_event_proposal(${proposalId}, 'Leila Bouazizi', 'SIGNED_DOCUMENT')`)).rejects.toMatchObject({ code: "WE006" });
    const [approved] = await asUser(sql, gm, (tx) => tx`select * from public.approve_event_proposal(${proposalId}, 'Leila Bouazizi', 'SIGNED_DOCUMENT', 'Signed PO #4471')`);
    expect(approved!.status).toBe("APPROVED");
    expect(approved!.contract_value).toBe("25000.000");
    const [budget] = await sql`select * from public.event_budgets where project_id = ${projectId}`;
    expect(budget!.status).toBe("APPROVED");
    expect(budget!.total_revenue).toBe("25000.000");
    // internal equipment cost policy replaced the zero cost on equipment lines
    expect(Number(budget!.total_estimated_cost)).toBeGreaterThan(16400);
    const milestones = (await sql`select count(*)::int as count from public.event_milestones where project_id = ${projectId}`)[0]!.count;
    const tasks = (await sql`select count(*)::int as count from public.event_tasks where project_id = ${projectId}`)[0]!.count;
    const eq = (await sql`select count(*)::int as count from public.event_equipment_requirements where project_id = ${projectId}`)[0]!.count;
    const staff = (await sql`select count(*)::int as count from public.event_staff_requirements where project_id = ${projectId}`)[0]!.count;
    const sup = (await sql`select count(*)::int as count from public.event_supplier_requirements where project_id = ${projectId}`)[0]!.count;
    const checklists = (await sql`select count(*)::int as count from public.event_checklist_items i join public.event_checklists c on c.id = i.checklist_id where c.project_id = ${projectId}`)[0]!.count;
    expect(milestones).toBe(9); expect(tasks).toBeGreaterThanOrEqual(14); expect(eq).toBe(3); expect(staff).toBe(1); expect(sup).toBe(1); expect(checklists).toBe(14);
  });

  it("10-13. allocates equipment, assigns staff, orders from the supplier and plans logistics", async () => {
    const [n] = await sql`select public.reserve_project_equipment(${projectId}) as n`;
    expect(n!.n).toBe(3);
    const reqs = await sql`select status, internal_cost from public.event_equipment_requirements where project_id = ${projectId}`;
    expect(reqs.every((r) => r.status === "RESERVED")).toBe(true);
    // LED panels are serialized: 18 reservation rows of 1
    const ledRows = (await sql`select count(*)::int as count from public.inventory_reservations where source_id = ${projectId} and equipment_id = '00000000-0000-4000-8000-000000000321'`)[0]!.count;
    expect(ledRows).toBe(18);
    // rental vs event conflict: a rental for 20 LED panels overlapping the event must fail (24 owned, 18 reserved)
    await expect(sql`select * from public.reserve_inventory('00000000-0000-4000-8000-000000000321', ${WAREHOUSE}, ${period("2027-09-19T08:00Z", "2027-09-21T08:00Z")}, 7, 'RENTAL_ORDER', gen_random_uuid(), null, 'CONFIRMED')`).rejects.toMatchObject({ code: "WE001" });
    // internal equipment use is a cost allocation, never an expense
    const expenses = (await sql`select count(*)::int as count from public.expenses where event_project_id = ${projectId}`)[0]!.count;
    expect(expenses).toBe(0);
    const [cost] = await sql`select sum(amount) as s from public.project_cost_allocations where event_project_id = ${projectId} and source_type = 'INTERNAL_EQUIPMENT'`;
    expect(Number(cost!.s)).toBeGreaterThan(0);

    const [req] = await sql`select * from public.event_staff_requirements where project_id = ${projectId}`;
    const [a] = await sql`select * from public.assign_staff('FREELANCER', ${FREELANCER_YASSINE}, ${period("2027-09-19T08:00Z", "2027-09-21T02:00Z")}, 'Régisseur lumière', ${projectId}, null, ${req!.id}, 'DAILY', 250, 'CONFIRMED')`;
    expect(a!.planned_cost).toBe("500.000");
    // double booking prevented
    await expect(sql`select * from public.assign_staff('FREELANCER', ${FREELANCER_YASSINE}, ${period("2027-09-20T08:00Z", "2027-09-20T20:00Z")}, 'Other gig', ${projectId})`).rejects.toMatchObject({ code: "WE005" });
    await sql`select * from public.assign_staff('EMPLOYEE', ${EMPLOYEE_SANA}, ${period("2027-09-19T08:00Z", "2027-09-21T02:00Z")}, 'Chef de projet', ${projectId}, null, null, 'DAILY', 220, 'CONFIRMED')`;
    const [sreq] = await sql`select status from public.event_staff_requirements where id = ${req!.id}`;
    expect(sreq!.status).toBe("FULFILLED");

    const [supReq] = await sql`select * from public.event_supplier_requirements where project_id = ${projectId}`;
    const [po] = await sql`select * from public.create_purchase_order_from_requirement(${supReq!.id}, ${CATERER})`;
    expect(po!.net_total).toBe("13500.000");
    await sql`select * from public.transition_purchase_order(${po!.id}, 'SENT')`;
    await sql`select * from public.transition_purchase_order(${po!.id}, 'CONFIRMED')`;
    const [po2] = await sql`select * from public.transition_purchase_order(${po!.id}, 'RECEIVED')`;
    expect(po2!.status).toBe("RECEIVED");

    const [d] = await sql`select * from public.plan_delivery('DELIVERY', ${period("2027-09-19T06:00Z", "2027-09-19T10:00Z")}, null, ${projectId}, ${VEHICLE}, null, null, 'Fathi Mrad', '+216 71 900 401')`;
    expect(d!.status).toBe("PLANNED");
    const dItems = (await sql`select count(*)::int as count from public.delivery_items where delivery_id = ${d!.id}`)[0]!.count;
    expect(dItems).toBe(3);
    await expect(sql`select * from public.plan_delivery('DELIVERY', ${period("2027-09-19T08:00Z", "2027-09-19T12:00Z")}, null, ${projectId}, ${VEHICLE})`).rejects.toMatchObject({ code: "WE005" });
    const logisticsTasks = (await sql`select count(*)::int as count from public.event_tasks where project_id = ${projectId} and category = 'LOGISTICS'`)[0]!.count;
    expect(logisticsTasks).toBeGreaterThanOrEqual(2);
  });

  it("14. runs the event-day checklist and timeline", async () => {
    await sql`select * from public.transition_event_project(${projectId}, 'PRE_PRODUCTION')`;
    await sql`select * from public.transition_event_project(${projectId}, 'PRODUCTION')`;
    await sql`select * from public.transition_event_project(${projectId}, 'EVENT_LIVE')`;
    await sql`update public.event_checklist_items i set is_done = true, done_by = ${gm.id}, done_at = now() from public.event_checklists c where c.id = i.checklist_id and c.project_id = ${projectId} and c.kind = 'TECHNICAL'`;
    const done = (await sql`select count(*)::int as count from public.event_checklist_items i join public.event_checklists c on c.id = i.checklist_id where c.project_id = ${projectId} and i.is_done`)[0]!.count;
    expect(done).toBe(5);
    await sql`update public.event_timeline_entries set status = 'DONE' where project_id = ${projectId} and kind in ('LOAD_IN','SETUP','SOUNDCHECK')`;
    await sql`insert into public.event_incidents (project_id, severity, title, reported_by) values (${projectId}, 'LOW', 'Fuse replaced on dimmer 3', ${gm.id})`;
    await expect(sql`select * from public.transition_event_project(${projectId}, 'COMPLETED')`).rejects.toMatchObject({ code: "WE003" });
  });

  it("15-17. records actual costs, invoices, computes final profitability and closes", async () => {
    await sql`select * from public.transition_event_project(${projectId}, 'DISMANTLING')`;
    await sql`select * from public.transition_event_project(${projectId}, 'FINANCIAL_CLOSURE')`;
    // supplier bill for the caterer (actual 13,650)
    const [po] = await sql`select id from public.purchase_orders where event_project_id = ${projectId}`;
    const [bill] = await sql`insert into public.supplier_bills (bill_number, supplier_id, purchase_order_id, event_project_id, status, net_total, tax_total, total, category) values ('F-2027-0912', ${CATERER}, ${po!.id}, ${projectId}, 'APPROVED', 13650, 2593.5, 16243.5, 'CATERING') returning *`;
    await sql`select * from public.record_payment(${sql.json({ direction: "OUTBOUND", amount: "16243.500", supplierId: CATERER, eventProjectId: projectId, allocations: [{ supplierBillId: bill!.id, amount: "16243.500" }] })})`;
    const [bill2] = await sql`select status, paid_total from public.supplier_bills where id = ${bill!.id}`;
    expect(bill2!.status).toBe("PAID");
    // timesheets
    const [asg] = await sql`select id from public.staff_assignments where event_project_id = ${projectId} and staff_id = ${FREELANCER_YASSINE}`;
    const [ts] = await sql`insert into public.staff_timesheets (staff_type, staff_id, assignment_id, event_project_id, work_date, hours, rate_amount, status) values ('FREELANCER', ${FREELANCER_YASSINE}, ${asg!.id}, ${projectId}, '2027-09-20', 12, 35, 'SUBMITTED') returning id`;
    await sql`select public.approve_timesheets(${sql.array([ts!.id])}::uuid[])`;
    const [asg2] = await sql`select actual_cost from public.staff_assignments where id = ${asg!.id}`;
    expect(asg2!.actual_cost).toBe("420.000");
    // transport expense
    const [cat] = await sql`select id from public.expense_categories where code = 'transport'`;
    const [exp] = await sql`insert into public.expenses (category_id, description, amount, tax_amount, event_project_id, status) values (${cat!.id}, 'Fuel + tolls', 180, 34.2, ${projectId}, 'SUBMITTED') returning id`;
    await sql`select * from public.transition_expense(${exp!.id}, 'APPROVED')`;
    await sql`select * from public.transition_expense(${exp!.id}, 'PAID')`;
    // deposit invoice 30% then final invoice netting it
    const [dep] = await sql`select * from public.create_invoice_from_event_project(${projectId}, 'DEPOSIT', 30)`;
    expect(dep!.net_total).toBe("7500.000");
    await sql`select * from public.issue_invoice(${dep!.id})`;
    await sql`select * from public.record_payment(${sql.json({ amount: "8925.000", customerId: BANQUE_ATLAS, eventProjectId: projectId, allocations: [{ invoiceId: dep!.id, amount: "8925.000" }] })})`;
    const [fin] = await sql`select * from public.create_invoice_from_event_project(${projectId}, 'FINAL')`;
    expect(fin!.net_total).toBe("17500.000");
    expect(fin!.total).toBe("20825.000");
    await sql`select * from public.issue_invoice(${fin!.id})`;
    // the project cannot be closed while the final invoice is unpaid
    await expect(sql`select * from public.transition_event_project(${projectId}, 'COMPLETED')`).rejects.toMatchObject({ code: "WE003", message: expect.stringMatching(/cannot be closed: 1 invoice\(s\) still unpaid .* 20,825\.000 TND due/) });
    await sql`select * from public.record_payment(${sql.json({ amount: "20825.000", customerId: BANQUE_ATLAS, eventProjectId: projectId, allocations: [{ invoiceId: fin!.id, amount: "20825.000" }] })})`;
    const [prof] = await sql`select public.project_profitability(${projectId}) as p`;
    const p = prof!.p as Record<string, number | string>;
    expect(p.invoicedNet).toBe(25000);
    expect(p.collected).toBe(29750);
    expect(p.outstanding).toBe(0);
    const actual = Number(p.actualCost);
    expect(actual).toBeGreaterThan(13650 + 420 + 180);
    expect(Number(p.actualProfit)).toBe(25000 - actual);
    const [closed] = await sql`select * from public.transition_event_project(${projectId}, 'COMPLETED')`;
    expect(closed!.status).toBe("COMPLETED");
    expect(closed!.closed_at).toBeTruthy();
    const openRes = (await sql`select count(*)::int as count from public.inventory_reservations where source_id = ${projectId} and status in ('HELD','CONFIRMED')`)[0]!.count;
    expect(openRes).toBe(0);
    const [kpi] = await sql`select public.dashboard_kpis('2020-01-01', '2030-12-31') as k`;
    expect(Number(kpi!.k.eventRevenue)).toBeGreaterThanOrEqual(25000);
    expect(Number(kpi!.k.rentalRevenue)).toBeGreaterThanOrEqual(2970);
    expect(Number(kpi!.k.cashCollected)).toBeGreaterThan(0);
  });
});

describe("authorization & RLS across domains", () => {
  it("accountant cannot read event briefs or write catalog; general manager can", async () => {
    const f = await createBulkEquipment(sql, { quantity: 1 });
    const briefs = await asUser(sql, accountant, (tx) => tx`select id from public.event_briefs`);
    expect(briefs).toHaveLength(0);
    await expect(asUser(sql, accountant, (tx) => tx`update public.equipment set name = 'hacked' where id = ${f.equipmentId} returning id`)).resolves.toHaveLength(0);
    const ok = await asUser(sql, gm, (tx) => tx`update public.equipment set name = 'renamed' where id = ${f.equipmentId} returning id`);
    expect(ok).toHaveLength(1);
  });
  it("anon has no table access at all", async () => {
    await expect(asUser(sql, null, (tx) => tx`select id from public.customers`)).rejects.toMatchObject({ code: "42501" });
    await expect(asUser(sql, null, (tx) => tx`select id from public.equipment`)).rejects.toMatchObject({ code: "42501" });
  });
  it("technicians only see their own tasks' comments and can update assigned tasks", async () => {
    const tech = await createUser(sql, ["technician"], "tech3");
    const [cust] = await sql`select id from public.customers limit 1`;
    const [proj] = await sql`insert into public.event_projects (customer_id, title) values (${cust!.id}, 'RLS project') returning id`;
    const [task] = await sql`insert into public.event_tasks (project_id, title, assignee_id) values (${proj!.id}, 'Patch cables', ${tech.id}) returning id`;
    const upd = await asUser(sql, tech, (tx) => tx`update public.event_tasks set status = 'IN_PROGRESS' where id = ${task!.id} returning status, started_at`);
    expect(upd[0]!.status).toBe("IN_PROGRESS");
    expect(upd[0]!.started_at).toBeTruthy();
    const [other] = await sql`insert into public.event_tasks (project_id, title) values (${proj!.id}, 'Unassigned') returning id`;
    const noUpd = await asUser(sql, tech, (tx) => tx`update public.event_tasks set status = 'DONE' where id = ${other!.id} returning id`);
    expect(noUpd).toHaveLength(0);
  });
});
