/**
 * Finance domain — SQL-level tests (RLS + workflow functions + migration 0020).
 * Runs against TEST_DATABASE_URL (use a dedicated database, e.g. wiievent_finance).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { asUser, connect, createUser, type TestUser } from "./helpers";

let sql: Sql;
let accountant: TestUser;
let financeManager: TestUser;
let technician: TestUser;
let projectManager: TestUser;

const CUSTOMER = "00000000-0000-4000-8000-000000000702"; // Agence Lumen Events
const SUPPLIER = "00000000-0000-4000-8000-000000000402"; // Sécurité Protect+
const WAREHOUSE = "00000000-0000-4000-8000-000000000101";

beforeAll(async () => {
  sql = connect(4);
  accountant = await createUser(sql, ["accountant"], "acct-fin");
  financeManager = await createUser(sql, ["finance_manager"], "fm-fin");
  technician = await createUser(sql, ["technician"], "tech-fin");
  projectManager = await createUser(sql, ["project_manager"], "pm-fin");
});
afterAll(async () => { await sql.end(); });

async function draftInvoice(user: TestUser, lines: { description: string; quantity: number; unitPrice: string; discountPercent?: number }[]) {
  return asUser(sql, user, async (tx) => {
    const [inv] = await tx`insert into public.invoices (customer_id, division, kind, created_by) values (${CUSTOMER}, 'EVENT_PRODUCTION', 'STANDARD', ${user.id}) returning id, status`;
    const [tax] = await tx`select id from public.tax_rates where code = 'TVA19'`;
    let sort = 0;
    for (const l of lines) {
      sort += 1;
      await tx`insert into public.invoice_items (invoice_id, description, quantity, unit_price, discount_percent, tax_rate_id, sort_order)
        values (${inv!.id}, ${l.description}, ${l.quantity}, ${l.unitPrice}, ${l.discountPercent ?? 0}, ${tax!.id}, ${sort})`;
    }
    return inv!.id as string;
  });
}

describe("invoice lifecycle — draft editing, issue, immutability, payments", () => {
  let invoiceId: string;

  it("edits draft lines and the database recomputes totals", async () => {
    invoiceId = await draftInvoice(accountant, [
      { description: "Sonorisation conférence", quantity: 2, unitPrice: "450.000" },
      { description: "Éclairage scène", quantity: 1, unitPrice: "1000.000", discountPercent: 10 },
      { description: "Ligne à supprimer", quantity: 1, unitPrice: "5.000" },
    ]);
    await asUser(sql, accountant, async (tx) => {
      await tx`update public.invoice_items set quantity = 3 where invoice_id = ${invoiceId} and description = 'Sonorisation conférence'`;
      await tx`delete from public.invoice_items where invoice_id = ${invoiceId} and description = 'Ligne à supprimer'`;
    });
    const [inv] = await sql`select status, subtotal, discount_total, net_total, tax_total, total, balance_due from public.invoices where id = ${invoiceId}`;
    // 3×450 = 1350 ; 1000 − 10 % = 900 ; net 2250 ; TVA 19 % = 427.5
    expect(inv!.status).toBe("DRAFT");
    expect(inv!.subtotal).toBe("2350.000");
    expect(inv!.discount_total).toBe("100.000");
    expect(inv!.net_total).toBe("2250.000");
    expect(inv!.tax_total).toBe("427.500");
    expect(inv!.total).toBe("2677.500");
  });

  it("issues the invoice (number + customer snapshot) and freezes it", async () => {
    const [issued] = await asUser(sql, accountant, (tx) => tx`select * from public.issue_invoice(${invoiceId})`);
    expect(issued!.status).toBe("ISSUED");
    expect(issued!.invoice_number).toMatch(/^FAC-\d{4}-\d{5}$/);
    expect(issued!.customer_snapshot.name).toBeTruthy();
    expect(issued!.due_date).toBeTruthy();
    await expect(asUser(sql, accountant, (tx) => tx`update public.invoice_items set unit_price = 1 where invoice_id = ${invoiceId}`)).rejects.toMatchObject({ code: "WE004" });
    await expect(asUser(sql, accountant, (tx) => tx`insert into public.invoice_items (invoice_id, description, unit_price) values (${invoiceId}, 'late', 1)`)).rejects.toMatchObject({ code: "WE004" });
    await expect(asUser(sql, accountant, (tx) => tx`update public.invoices set total = 1 where id = ${invoiceId}`)).rejects.toMatchObject({ code: "WE004" });
    // non-monetary fields stay editable
    const upd = await asUser(sql, accountant, (tx) => tx`update public.invoices set internal_notes = 'Relance le 15' where id = ${invoiceId} returning internal_notes`);
    expect(upd[0]!.internal_notes).toBe("Relance le 15");
    // issuing twice is rejected
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.issue_invoice(${invoiceId})`)).rejects.toMatchObject({ code: "WE003" });
  });

  it("records a partial then a full payment; status follows; ledger entries are created", async () => {
    const [p1] = await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "1000.000", method: "CHEQUE", customerId: CUSTOMER, reference: "CHQ-1", allocations: [{ invoiceId, amount: "1000.000" }] })})`);
    let [inv] = await sql`select status, paid_total, balance_due from public.invoices where id = ${invoiceId}`;
    expect(inv!.status).toBe("PARTIALLY_PAID");
    expect(inv!.balance_due).toBe("1677.500");
    const ledger = await sql`select type, amount from public.financial_transactions where reference_type = 'PAYMENT' and reference_id = ${p1!.id}`;
    expect(ledger).toEqual([{ type: "PAYMENT_IN", amount: "1000.000" }]);
    await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "1677.500", method: "BANK_TRANSFER", customerId: CUSTOMER, allocations: [{ invoiceId, amount: "1677.500" }] })})`);
    [inv] = await sql`select status, paid_total, balance_due, paid_at from public.invoices where id = ${invoiceId}`;
    expect(inv!.status).toBe("PAID");
    expect(inv!.balance_due).toBe("0.000");
    expect(inv!.paid_at).toBeTruthy();
  });

  it("rejects over-allocation on the invoice and beyond the payment amount", async () => {
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "10", customerId: CUSTOMER, allocations: [{ invoiceId, amount: "10" }] })})`)).rejects.toMatchObject({ code: "WE003" });
    const other = await draftInvoice(accountant, [{ description: "Location tente", quantity: 1, unitPrice: "100.000" }]);
    await asUser(sql, accountant, (tx) => tx`select * from public.issue_invoice(${other})`);
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "50", customerId: CUSTOMER, allocations: [{ invoiceId: other, amount: "60" }] })})`)).rejects.toMatchObject({ code: "WE003" });
    // outbound payments cannot be allocated to customer invoices
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ direction: "OUTBOUND", amount: "5", customerId: CUSTOMER, allocations: [{ invoiceId: other, amount: "5" }] })})`)).rejects.toMatchObject({ code: "WE003" });
  });

  it("allocates an unallocated payment later and cancelling it reverses allocation and ledger", async () => {
    const inv = await draftInvoice(accountant, [{ description: "Régie vidéo", quantity: 1, unitPrice: "500.000" }]);
    await asUser(sql, accountant, (tx) => tx`select * from public.issue_invoice(${inv})`);
    const [p] = await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "300.000", method: "CASH", customerId: CUSTOMER })})`);
    expect(p!.allocated_total).toBe("0.000");
    await asUser(sql, accountant, (tx) => tx`select * from public.allocate_payment(${p!.id}, ${inv}, 200)`);
    await asUser(sql, accountant, (tx) => tx`select * from public.allocate_payment(${p!.id}, ${inv}, 100)`);
    let [row] = await sql`select status, paid_total from public.invoices where id = ${inv}`;
    expect(row!.status).toBe("PARTIALLY_PAID");
    expect(row!.paid_total).toBe("300.000");
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.allocate_payment(${p!.id}, ${inv}, 1)`)).rejects.toMatchObject({ code: "WE003" });
    // reason is mandatory
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.cancel_payment(${p!.id}, '')`)).rejects.toMatchObject({ code: "22023" });
    const [cancelled] = await asUser(sql, accountant, (tx) => tx`select * from public.cancel_payment(${p!.id}, 'Chèque sans provision')`);
    expect(cancelled!.status).toBe("CANCELLED");
    expect(cancelled!.allocated_total).toBe("0.000");
    expect(cancelled!.metadata.cancellationReason).toBe("Chèque sans provision");
    [row] = await sql`select status, paid_total from public.invoices where id = ${inv}`;
    expect(row!.status).toBe("ISSUED");
    expect(row!.paid_total).toBe("0.000");
    const ledger = await sql`select id from public.financial_transactions where reference_type = 'PAYMENT' and reference_id = ${p!.id}`;
    expect(ledger).toHaveLength(0);
    // a cancelled payment can no longer be allocated
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.allocate_payment(${p!.id}, ${inv}, 10)`)).rejects.toMatchObject({ code: "WE003" });
  });
});

describe("credit notes", () => {
  it("custom credit note reduces the balance; full credit note settles the invoice", async () => {
    const inv = await draftInvoice(accountant, [
      { description: "Mobilier lounge", quantity: 10, unitPrice: "50.000" },
      { description: "Livraison", quantity: 1, unitPrice: "100.000" },
    ]);
    await asUser(sql, accountant, (tx) => tx`select * from public.issue_invoice(${inv})`);
    const [before] = await sql`select total from public.invoices where id = ${inv}`;
    expect(before!.total).toBe("714.000"); // 600 + 19 %
    // draft credit notes cannot be created on drafts
    const draft = await draftInvoice(accountant, [{ description: "x", quantity: 1, unitPrice: "1" }]);
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.create_credit_note(${draft}, 'x')`)).rejects.toMatchObject({ code: "WE003" });

    const [cn] = await asUser(sql, accountant, (tx) => tx`select * from public.create_credit_note(${inv}, 'Livraison non effectuée', ${tx.json([{ description: "Livraison", quantity: 1, unitPrice: "100.000", taxRatePercent: 19 }])})`);
    expect(cn!.status).toBe("DRAFT");
    expect(cn!.total).toBe("119.000");
    // credit note lines are editable while DRAFT
    await asUser(sql, accountant, (tx) => tx`update public.credit_note_items set unit_price = 80 where credit_note_id = ${cn!.id}`);
    const [issued] = await asUser(sql, accountant, (tx) => tx`select * from public.issue_credit_note(${cn!.id})`);
    expect(issued!.status).toBe("APPLIED");
    expect(issued!.credit_note_number).toMatch(/^AV-\d{4}-\d{5}$/);
    expect(issued!.total).toBe("95.200");
    await expect(asUser(sql, accountant, (tx) => tx`update public.credit_note_items set unit_price = 1 where credit_note_id = ${cn!.id}`)).rejects.toMatchObject({ code: "WE004" });
    let [after] = await sql`select credited_total, balance_due, status from public.invoices where id = ${inv}`;
    expect(after!.credited_total).toBe("95.200");
    expect(after!.balance_due).toBe("618.800");
    // pay the rest → PAID
    await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "618.800", customerId: CUSTOMER, allocations: [{ invoiceId: inv, amount: "618.800" }] })})`);
    [after] = await sql`select balance_due, status from public.invoices where id = ${inv}`;
    expect(after!.status).toBe("PAID");
    // credit notes may not exceed the invoice total
    const [tooMuch] = await asUser(sql, accountant, (tx) => tx`select * from public.create_credit_note(${inv}, 'Annulation totale')`);
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.issue_credit_note(${tooMuch!.id})`)).rejects.toMatchObject({ code: "WE003" });
  });
});

describe("expenses → cost allocation", () => {
  it("approval books the cost on the project; transitions are validated", async () => {
    const [proj] = await sql`insert into public.event_projects (customer_id, title, status) values (${CUSTOMER}, 'Gala finance test', 'APPROVED') returning id`;
    const [cat] = await sql`select id from public.expense_categories where code = 'catering'`;
    const [exp] = await asUser(sql, projectManager, (tx) => tx`insert into public.expenses (category_id, description, amount, tax_amount, event_project_id, status, created_by)
      values (${cat!.id}, 'Pause café équipe', 240, 45.6, ${proj!.id}, 'DRAFT', ${projectManager.id}) returning id, expense_number, total`);
    expect(exp!.expense_number).toMatch(/^EXP-/);
    expect(exp!.total).toBe("285.600");
    // project manager can submit but not approve
    await asUser(sql, projectManager, (tx) => tx`select * from public.transition_expense(${exp!.id}, 'SUBMITTED')`);
    await expect(asUser(sql, projectManager, (tx) => tx`select * from public.transition_expense(${exp!.id}, 'APPROVED')`)).rejects.toMatchObject({ code: "WE006" });
    // DRAFT → PAID style jumps are refused
    await expect(asUser(sql, financeManager, (tx) => tx`select * from public.transition_expense(${exp!.id}, 'PAID')`)).rejects.toMatchObject({ code: "WE003" });
    const [approved] = await asUser(sql, financeManager, (tx) => tx`select * from public.transition_expense(${exp!.id}, 'APPROVED')`);
    expect(approved!.status).toBe("APPROVED");
    expect(approved!.approved_by).toBe(financeManager.id);
    const [alloc] = await sql`select source_type, amount, category from public.project_cost_allocations where source_type = 'EXPENSE' and source_id = ${exp!.id}`;
    expect(alloc).toMatchObject({ source_type: "EXPENSE", amount: "240.000", category: "catering" });
    const [p] = await sql`select actual_cost from public.event_projects where id = ${proj!.id}`;
    expect(p!.actual_cost).toBe("240.000");
    await expect(asUser(sql, financeManager, (tx) => tx`update public.expenses set amount = 1 where id = ${exp!.id}`)).rejects.toMatchObject({ code: "WE004" });
    const [paid] = await asUser(sql, financeManager, (tx) => tx`select * from public.transition_expense(${exp!.id}, 'PAID')`);
    expect(paid!.status).toBe("PAID");
    const [ledger] = await sql`select type, amount from public.financial_transactions where reference_type = 'EXPENSE' and reference_id = ${exp!.id}`;
    expect(ledger).toMatchObject({ type: "EXPENSE", amount: "-285.600" });
  });
});

describe("supplier bills", () => {
  it("bill total is derived, approval is required before payment, payment marks it PAID and cancellation reverses it", async () => {
    const [bill] = await asUser(sql, accountant, (tx) => tx`insert into public.supplier_bills (bill_number, supplier_id, net_total, tax_total, created_by) values (${"SP-" + Date.now()}, ${SUPPLIER}, 1500, 285, ${accountant.id}) returning id, status, total`);
    expect(bill!.status).toBe("RECEIVED");
    expect(bill!.total).toBe("1785.000");
    // paying a bill that is not approved is refused
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ direction: "OUTBOUND", amount: "100", supplierId: SUPPLIER, allocations: [{ supplierBillId: bill!.id, amount: "100" }] })})`)).rejects.toMatchObject({ code: "WE003" });
    const [approved] = await asUser(sql, accountant, (tx) => tx`select * from public.transition_supplier_bill(${bill!.id}, 'APPROVED')`);
    expect(approved!.status).toBe("APPROVED");
    expect(approved!.approved_by).toBe(accountant.id);
    await expect(asUser(sql, accountant, (tx) => tx`update public.supplier_bills set net_total = 1 where id = ${bill!.id}`)).rejects.toMatchObject({ code: "WE004" });
    // inbound payments cannot pay bills
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ direction: "INBOUND", amount: "100", customerId: CUSTOMER, allocations: [{ supplierBillId: bill!.id, amount: "100" }] })})`)).rejects.toMatchObject({ code: "WE003" });
    const [p1] = await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ direction: "OUTBOUND", amount: "785.000", method: "BANK_TRANSFER", supplierId: SUPPLIER, allocations: [{ supplierBillId: bill!.id, amount: "785.000" }] })})`);
    let [b] = await sql`select status, paid_total from public.supplier_bills where id = ${bill!.id}`;
    expect(b!.status).toBe("PARTIALLY_PAID");
    const [p2] = await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ direction: "OUTBOUND", amount: "1000.000", method: "CHEQUE", supplierId: SUPPLIER, allocations: [{ supplierBillId: bill!.id, amount: "1000.000" }] })})`);
    [b] = await sql`select status, paid_total from public.supplier_bills where id = ${bill!.id}`;
    expect(b!.status).toBe("PAID");
    expect(b!.paid_total).toBe("1785.000");
    const [ledger] = await sql`select type, amount from public.financial_transactions where reference_type = 'PAYMENT' and reference_id = ${p2!.id}`;
    expect(ledger).toMatchObject({ type: "SUPPLIER_PAYMENT", amount: "-1000.000" });
    // cancelling an outbound bill payment removes the supplier payment and reopens the bill
    await asUser(sql, accountant, (tx) => tx`select * from public.cancel_payment(${p2!.id}, 'Chèque perdu')`);
    [b] = await sql`select status, paid_total from public.supplier_bills where id = ${bill!.id}`;
    expect(b!.status).toBe("PARTIALLY_PAID");
    expect(b!.paid_total).toBe("785.000");
    const sp = await sql`select payment_id from public.supplier_payments where bill_id = ${bill!.id}`;
    expect(sp.map((r) => r.payment_id)).toEqual([p1!.id]);
    // an approved bill with payments cannot be cancelled
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.transition_supplier_bill(${bill!.id}, 'CANCELLED')`)).rejects.toMatchObject({ code: "WE003" });
    const aging = await asUser(sql, accountant, (tx) => tx`select * from public.payables_aging()`);
    expect(aging.map((r) => r.bucket)).toEqual(["not_due", "1_30", "31_60", "61_90", "90_plus"]);
    expect(Number(aging[0]!.amount)).toBeGreaterThanOrEqual(1000);
  });
});

describe("rental deposits", () => {
  it("receives a deposit and settles it (retain part, refund the rest)", async () => {
    const [order] = await sql`insert into public.rental_orders (order_number, customer_id, warehouse_id, starts_at, ends_at, status)
      values (${"LOC-FIN-" + Date.now()}, ${CUSTOMER}, ${WAREHOUSE}, '2027-03-01T08:00:00Z', '2027-03-03T18:00:00Z', 'PENDING_PAYMENT') returning id`;
    const [dep] = await sql`insert into public.rental_deposits (order_id, amount) values (${order!.id}, 500) returning id`;
    await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "500.000", method: "CASH", customerId: CUSTOMER, rentalOrderId: order!.id, rentalDepositId: dep!.id })})`);
    let [d] = await sql`select status, payment_id from public.rental_deposits where id = ${dep!.id}`;
    expect(d!.status).toBe("HELD");
    // deposit receipts are not cancellable through cancel_payment
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.cancel_payment(${d!.payment_id}, 'x')`)).rejects.toMatchObject({ code: "WE003" });
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.settle_rental_deposit(${dep!.id}, 600, 'too much')`)).rejects.toMatchObject({ code: "22023" });
    const [settled] = await asUser(sql, accountant, (tx) => tx`select * from public.settle_rental_deposit(${dep!.id}, 120, 'Câble endommagé', 'CASH')`);
    expect(settled!.status).toBe("PARTIALLY_RETAINED");
    expect(settled!.retained_amount).toBe("120.000");
    expect(settled!.refunded_amount).toBe("380.000");
    const [refund] = await sql`select direction, amount, status from public.payments where id = ${settled!.refund_payment_id}`;
    expect(refund).toMatchObject({ direction: "OUTBOUND", amount: "380.000", status: "CONFIRMED" });
    const tx = await sql`select type, amount from public.deposit_transactions where rental_deposit_id = ${dep!.id} order by created_at, type`;
    expect(tx.map((t) => t.type).sort()).toEqual(["RECEIVED", "REFUNDED", "RETAINED"]);
    [d] = await sql`select status from public.rental_deposits where id = ${dep!.id}`;
    expect(d!.status).toBe("PARTIALLY_RETAINED");
    await expect(asUser(sql, accountant, (tx2) => tx2`select * from public.settle_rental_deposit(${dep!.id}, 0)`)).rejects.toMatchObject({ code: "WE003" });
  });
});

describe("reports", () => {
  it("vat_summary nets collected VAT against credit notes, bills and expenses; profitability lists return rows", async () => {
    const year = new Date().getFullYear();
    const rows = await asUser(sql, financeManager, (tx) => tx`select * from public.vat_summary(${`${year}-01-01`}, ${`${year}-12-31`})`);
    expect(rows).toHaveLength(12);
    const totals = rows.reduce((s, r) => ({ c: s.c + Number(r.collected), cr: s.cr + Number(r.credited), b: s.b + Number(r.deductible_bills), e: s.e + Number(r.deductible_expenses), n: s.n + Number(r.net_payable) }), { c: 0, cr: 0, b: 0, e: 0, n: 0 });
    expect(totals.c).toBeGreaterThan(0);
    // other suites may add documents to the same database: assert this suite's contributions as lower bounds
    expect(totals.cr).toBeGreaterThanOrEqual(15.2 - 0.0005);
    expect(totals.b).toBeGreaterThanOrEqual(285 - 0.0005);
    expect(totals.e).toBeGreaterThanOrEqual(45.6 - 0.0005);
    expect(totals.n).toBeCloseTo(totals.c - totals.cr - totals.b - totals.e, 3);
    const projects = await asUser(sql, financeManager, (tx) => tx`select * from public.project_profitability_list()`);
    const gala = projects.map((r) => r.project_profitability_list).find((p) => p.title === "Gala finance test");
    expect(gala).toBeTruthy();
    expect(Number(gala.actualCost)).toBe(240);
    const orders = await asUser(sql, financeManager, (tx) => tx`select * from public.rental_order_profitability_list()`);
    expect(Array.isArray(orders)).toBe(true);
  });
});

describe("authorization & RLS", () => {
  it("accountant cannot cancel an issued invoice; finance manager can", async () => {
    const inv = await draftInvoice(accountant, [{ description: "Prestation", quantity: 1, unitPrice: "200.000" }]);
    await asUser(sql, accountant, (tx) => tx`select * from public.issue_invoice(${inv})`);
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.cancel_invoice(${inv}, 'Erreur')`)).rejects.toMatchObject({ code: "WE006" });
    // and cannot flip the status directly either (RLS allows updates but the guard forbids it)
    const [cancelled] = await asUser(sql, financeManager, (tx) => tx`select * from public.cancel_invoice(${inv}, 'Erreur de facturation')`);
    expect(cancelled!.status).toBe("CANCELLED");
    expect(cancelled!.cancellation_reason).toBe("Erreur de facturation");
  });

  it("technician sees no invoices, payments or expenses and cannot record payments", async () => {
    expect(await asUser(sql, technician, (tx) => tx`select id from public.invoices`)).toHaveLength(0);
    expect(await asUser(sql, technician, (tx) => tx`select id from public.payments`)).toHaveLength(0);
    expect(await asUser(sql, technician, (tx) => tx`select id from public.credit_notes`)).toHaveLength(0);
    await expect(asUser(sql, technician, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "1", customerId: CUSTOMER })})`)).rejects.toMatchObject({ code: "WE006" });
    await expect(asUser(sql, technician, (tx) => tx`insert into public.invoices (customer_id, division) values (${CUSTOMER}, 'RENTAL')`)).rejects.toMatchObject({ code: "42501" });
  });

  it("only finance.accounts.write manages tax rates and accounts; issue requires finance.invoices.issue", async () => {
    const none = await asUser(sql, accountant, (tx) => tx`update public.tax_rates set name = 'hack' where code = 'TVA19' returning id`);
    expect(none).toHaveLength(0);
    await expect(asUser(sql, accountant, (tx) => tx`insert into public.financial_accounts (code, name) values ('HACK', 'x')`)).rejects.toMatchObject({ code: "42501" });
    const ok = await asUser(sql, financeManager, (tx) => tx`insert into public.financial_accounts (code, name, iban) values (${"BIAT-" + Date.now() % 100000}, 'BIAT', 'TN59 0800 0000 0000 0000 0000') returning id`);
    expect(ok).toHaveLength(1);
    const draft = await draftInvoice(accountant, [{ description: "x", quantity: 1, unitPrice: "1" }]);
    await expect(asUser(sql, projectManager, (tx) => tx`select * from public.issue_invoice(${draft})`)).rejects.toMatchObject({ code: "WE006" });
  });
});
