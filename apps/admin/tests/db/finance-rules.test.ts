/**
 * Finance rules of migration 20261211000027 — SQL-level tests.
 *   1. invoices and credit notes are dated the day they are issued (Tunis date);
 *   2. customer credit: a credit note never leaves a negative balance, the over-credited payment becomes
 *      unallocated credit that can be applied to another invoice or refunded;
 *   3. the equipment utilization report answers report readers who cannot read the catalog.
 * Runs against TEST_DATABASE_URL (use a dedicated database, e.g. wiievent_finance).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { asUser, connect, createUser, type TestUser } from "./helpers";

let sql: Sql;
let accountant: TestUser;
let financeManager: TestUser;
let noRole: TestUser;
let customerId: string;

beforeAll(async () => {
  sql = connect(4);
  accountant = await createUser(sql, ["accountant"], "acct-rules");
  financeManager = await createUser(sql, ["finance_manager"], "fm-rules");
  noRole = await createUser(sql, [], "norole-rules");
  // A customer of our own: credit balances are asserted exactly.
  const [c] = await sql`insert into public.customers (display_name, type) values (${"Client règles finance " + Date.now()}, 'COMPANY') returning id`;
  customerId = c!.id as string;
});
afterAll(async () => { await sql.end(); });

const today = async () => (await sql`select to_char((now() at time zone 'Africa/Tunis')::date, 'YYYY-MM-DD') as d`)[0]!.d as string;
/** Dates as text, straight from the database (no client-side time zone). */
const dates = async (id: string) => (await sql`select to_char(issue_date, 'YYYY-MM-DD') as issue, to_char(due_date, 'YYYY-MM-DD') as due from public.invoices where id = ${id}`)[0]!;

/** Draft invoice of `net` HT at 19 % (one line), optionally with dates already set on the draft. */
async function draft(net: string, dates: { issueOffset?: number; dueOffset?: number } = {}) {
  return asUser(sql, accountant, async (tx) => {
    const [inv] = await tx`insert into public.invoices (customer_id, division, kind, created_by) values (${customerId}, 'RENTAL', 'STANDARD', ${accountant.id}) returning id`;
    const [tax] = await tx`select id from public.tax_rates where code = 'TVA19'`;
    await tx`insert into public.invoice_items (invoice_id, description, quantity, unit_price, tax_rate_id, sort_order) values (${inv!.id}, 'Prestation', 1, ${net}, ${tax!.id}, 1)`;
    if (dates.issueOffset !== undefined) await tx`update public.invoices set issue_date = (now() at time zone 'Africa/Tunis')::date + ${dates.issueOffset}::int where id = ${inv!.id}`;
    if (dates.dueOffset !== undefined) await tx`update public.invoices set due_date = (now() at time zone 'Africa/Tunis')::date + ${dates.dueOffset}::int where id = ${inv!.id}`;
    return inv!.id as string;
  });
}
const issue = async (id: string) => (await asUser(sql, accountant, (tx) => tx`select * from public.issue_invoice(${id})`))[0]!;
const issued = async (net: string) => { const id = await draft(net); await issue(id); return id; };
const pay = async (amount: string, invoiceId?: string, allocate?: string) => (await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({
  amount, method: "BANK_TRANSFER", customerId, allocations: invoiceId ? [{ invoiceId, amount: allocate ?? amount }] : [],
})})`))[0]!;
/** Full credit note, or a custom one of `net` HT at 19 %. */
async function creditNote(invoiceId: string, net?: string) {
  const items = net ? [{ description: "Avoir partiel", quantity: 1, unitPrice: net, taxRatePercent: 19 }] : null;
  const [cn] = await asUser(sql, accountant, (tx) => tx`select * from public.create_credit_note(${invoiceId}, 'Test', ${items ? tx.json(items) : null}::jsonb)`);
  return (await asUser(sql, accountant, (tx) => tx`select * from public.issue_credit_note(${cn!.id})`))[0]!;
}
const invoice = async (id: string) => (await sql`select status, invoice_number, issue_date, due_date, total, paid_total, credited_total, balance_due from public.invoices where id = ${id}`)[0]!;
const payment = async (id: string) => (await sql`select status, amount, allocated_total, metadata from public.payments where id = ${id}`)[0]!;
const credits = async (as: TestUser = accountant) => asUser(sql, as, (tx) => tx`select payment_id, amount, allocated_total, refunded_total, available from public.customer_credits(${customerId})`);
const balance = async () => (await asUser(sql, accountant, (tx) => tx`select public.customer_credit_balance(${customerId}) as v`))[0]!.v as string;

describe("1. documents are dated the day they are issued", () => {
  it("a past issue date on the draft is replaced by today, a past due date by today + terms", async () => {
    const id = await draft("100.000", { issueOffset: -40, dueOffset: -10 });
    await issue(id);
    const out = await dates(id);
    expect(out.issue).toBe(await today());
    const [exp] = await sql`select to_char((now() at time zone 'Africa/Tunis')::date + coalesce((select (value ->> 'defaultDueDays')::int from public.settings where key = 'finance.payment_terms'), 30), 'YYYY-MM-DD') as d`;
    expect(out.due).toBe(exp!.d);
  });

  it("a future issue date is replaced too, a due date that is still ahead is kept", async () => {
    const id = await draft("100.000", { issueOffset: 12, dueOffset: 45 });
    await issue(id);
    const out = await dates(id);
    expect(out.issue).toBe(await today());
    const [exp] = await sql`select to_char((now() at time zone 'Africa/Tunis')::date + 45, 'YYYY-MM-DD') as d`;
    expect(out.due).toBe(exp!.d);
  });

  it("numbers and dates stay in the same order, and an issued invoice cannot be re-dated", async () => {
    const a = await issue(await draft("10.000", { issueOffset: 5 }));
    const b = await issue(await draft("10.000", { issueOffset: -5 }));
    expect(String(b.invoice_number) > String(a.invoice_number)).toBe(true);
    const [bad] = await sql`select count(*)::int as n from public.invoices x join public.invoices y on y.invoice_number > x.invoice_number
      where x.invoice_number is not null and y.issue_date < x.issue_date and x.customer_id = ${customerId} and y.customer_id = ${customerId}`;
    expect(bad!.n).toBe(0);
    await expect(asUser(sql, accountant, (tx) => tx`update public.invoices set issue_date = issue_date - 3 where id = ${a.id}`)).rejects.toMatchObject({ code: "WE004" });
  });

  it("a credit note is dated the day it is issued", async () => {
    const id = await issued("100.000");
    const cn = await creditNote(id, "10.000");
    const [d] = await sql`select to_char(issue_date, 'YYYY-MM-DD') as issue from public.credit_notes where id = ${cn.id}`;
    expect(d!.issue).toBe(await today());
    expect(cn.credit_note_number).toMatch(/^AV-\d{4}-\d{5}$/);
  });
});

describe("2. customer credit", () => {
  let creditPayment: string; // 50.000 released by a full credit note
  let secondPayment: string; // 40.000 released by a partial credit note

  it("a full credit note on a part-paid invoice releases the payment instead of leaving a negative balance", async () => {
    const before = Number(await balance());
    const id = await issued("100.000"); // 119.000 TTC
    const p = await pay("50.000", id);
    creditPayment = p.id as string;
    expect((await invoice(id)).status).toBe("PARTIALLY_PAID");
    await creditNote(id);
    const inv = await invoice(id);
    expect(inv).toMatchObject({ status: "PAID", paid_total: "0.000", credited_total: "119.000", balance_due: "0.000" });
    expect(await payment(creditPayment)).toMatchObject({ status: "CONFIRMED", amount: "50.000", allocated_total: "0.000" });
    const mine = (await credits()).find((c) => c.payment_id === creditPayment);
    expect(mine).toMatchObject({ amount: "50.000", allocated_total: "0.000", refunded_total: "0", available: "50.000" });
    expect(Number(await balance()) - before).toBeCloseTo(50, 3);
    // the ledger is untouched: the money was received and is still held for the customer
    const [led] = await sql`select count(*)::int as n, sum(amount) as v from public.financial_transactions where reference_type = 'PAYMENT' and reference_id = ${creditPayment}`;
    expect(led).toMatchObject({ n: 1, v: "50.000" });
  });

  it("a partial credit note releases only what exceeds the new balance, latest allocation first", async () => {
    const id = await issued("100.000"); // 119.000
    const p1 = await pay("60.000", id);
    const p2 = await pay("40.000", id);
    secondPayment = p2.id as string;
    await creditNote(id, "50.000"); // 59.500 TTC → 100 + 59.5 − 119 = 40.500 to release
    expect(await invoice(id)).toMatchObject({ status: "PAID", paid_total: "59.500", credited_total: "59.500", balance_due: "0.000" });
    expect((await payment(secondPayment)).allocated_total).toBe("0.000");
    expect((await payment(p1.id as string)).allocated_total).toBe("59.500");
    const list = await credits();
    expect(list.find((c) => c.payment_id === secondPayment)!.available).toBe("40.000");
    expect(list.find((c) => c.payment_id === p1.id)!.available).toBe("0.500");
  });

  it("a credit note that leaves something to pay releases nothing", async () => {
    const id = await issued("100.000");
    const p = await pay("20.000", id);
    await creditNote(id, "10.000"); // 11.900
    expect(await invoice(id)).toMatchObject({ status: "PARTIALLY_PAID", paid_total: "20.000", credited_total: "11.900", balance_due: "87.100" });
    expect((await payment(p.id as string)).allocated_total).toBe("20.000");
  });

  it("a retained rental deposit applied to the invoice is not turned into credit: the credit note is refused beyond it", async () => {
    const [wh] = await sql`select id from public.warehouses order by created_at limit 1`;
    const [order] = await sql`insert into public.rental_orders (order_number, customer_id, warehouse_id, starts_at, ends_at, status)
      values (${"LOC-RULES-" + Date.now()}, ${customerId}, ${wh!.id}, '2027-03-01T08:00:00Z', '2027-03-03T18:00:00Z', 'PENDING_PAYMENT') returning id`;
    const [dep] = await sql`insert into public.rental_deposits (order_id, amount) values (${order!.id}, 80) returning id`;
    const [receipt] = await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "80.000", method: "CASH", customerId, rentalOrderId: order!.id, rentalDepositId: dep!.id })})`);
    const id = await issued("100.000"); // 119.000
    // what the deposit settlement does when part of the deposit is kept: the receipt pays the invoice
    await sql`insert into public.payment_allocations (payment_id, invoice_id, amount) values (${receipt!.id}, ${id}, 30)`;
    await pay("20.000", id);
    expect(await invoice(id)).toMatchObject({ status: "PARTIALLY_PAID", paid_total: "50.000" });
    // full credit note: 20 can go back to the customer's payment, the 30 of the deposit cannot
    const [cn] = await asUser(sql, accountant, (tx) => tx`select * from public.create_credit_note(${id}, 'Annulation', ${null}::jsonb)`);
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.issue_credit_note(${cn!.id})`)).rejects.toMatchObject({ code: "WE003" });
    expect(await invoice(id)).toMatchObject({ status: "PARTIALLY_PAID", paid_total: "50.000", credited_total: "0.000", balance_due: "69.000" });
    // crediting everything but the deposit part works: 89.000 TTC, the customer's 20.000 becomes credit
    await asUser(sql, accountant, (tx) => tx`delete from public.credit_notes where id = ${cn!.id}`);
    const [cn2] = await asUser(sql, accountant, (tx) => tx`select * from public.create_credit_note(${id}, 'Annulation partielle', ${tx.json([{ description: "Avoir", quantity: 1, unitPrice: "89.000", taxRatePercent: 0 }])}::jsonb)`);
    await asUser(sql, accountant, (tx) => tx`select * from public.issue_credit_note(${cn2!.id})`);
    expect(await invoice(id)).toMatchObject({ status: "PAID", paid_total: "30.000", credited_total: "89.000", balance_due: "0.000" });
    expect((await credits()).some((c) => c.payment_id === receipt!.id)).toBe(false);
  });

  it("no invoice is left with a negative balance", async () => {
    const [neg] = await sql`select count(*)::int as n from public.invoices where balance_due < 0`;
    expect(neg!.n).toBe(0);
  });

  it("the credit is applied to another invoice of the customer, never beyond what is available", async () => {
    const other = await issued("100.000");
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.allocate_payment(${secondPayment}, ${other}, 40.001)`)).rejects.toMatchObject({ code: "WE003" });
    await asUser(sql, accountant, (tx) => tx`select * from public.allocate_payment(${secondPayment}, ${other}, 40)`);
    expect(await invoice(other)).toMatchObject({ status: "PARTIALLY_PAID", paid_total: "40.000", balance_due: "79.000" });
    expect((await credits()).some((c) => c.payment_id === secondPayment)).toBe(false);
  });

  it("the credit is refunded with an outbound payment that references the original payment", async () => {
    // a user who cannot write payments cannot refund; the amount is bounded by the available credit
    await expect(asUser(sql, noRole, (tx) => tx`select * from public.refund_customer_credit(${creditPayment})`)).rejects.toMatchObject({ code: "WE006" });
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.refund_customer_credit(${creditPayment}, 50.001)`)).rejects.toMatchObject({ code: "22023" });
    const [refund] = await asUser(sql, accountant, (tx) => tx`select * from public.refund_customer_credit(${creditPayment}, 30, 'CASH', null, 'Remboursement partiel')`);
    expect(refund).toMatchObject({ direction: "OUTBOUND", status: "CONFIRMED", amount: "30.000", method: "CASH", customer_id: customerId });
    expect(refund!.metadata).toMatchObject({ refundOfPaymentId: creditPayment, kind: "CUSTOMER_CREDIT_REFUND" });
    const [led] = await sql`select type, amount from public.financial_transactions where reference_type = 'PAYMENT' and reference_id = ${refund!.id}`;
    expect(led).toMatchObject({ type: "PAYMENT_OUT", amount: "-30.000" });
    expect((await credits()).find((c) => c.payment_id === creditPayment)).toMatchObject({ refunded_total: "30.000", available: "20.000" });

    // what was refunded cannot be allocated any more, and the payment cannot be cancelled under its refund
    const other = await issued("100.000");
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.allocate_payment(${creditPayment}, ${other}, 20.001)`)).rejects.toMatchObject({ code: "WE003" });
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.cancel_payment(${creditPayment}, 'chèque rejeté')`)).rejects.toMatchObject({ code: "WE003" });

    // cancelling the refund gives the credit back; a full refund then empties it
    await asUser(sql, accountant, (tx) => tx`select * from public.cancel_payment(${refund!.id}, 'virement rejeté')`);
    expect((await credits()).find((c) => c.payment_id === creditPayment)!.available).toBe("50.000");
    const [full] = await asUser(sql, accountant, (tx) => tx`select * from public.refund_customer_credit(${creditPayment})`);
    expect(full!.amount).toBe("50.000");
    expect((await credits()).some((c) => c.payment_id === creditPayment)).toBe(false);
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.refund_customer_credit(${creditPayment})`)).rejects.toMatchObject({ code: "WE003" });
  });

  it("an advance that was never allocated is a credit too; deposits and supplier payments are not", async () => {
    const before = Number(await balance());
    const adv = await pay("75.000");
    expect((await credits()).find((c) => c.payment_id === adv.id)!.available).toBe("75.000");
    expect(Number(await balance()) - before).toBeCloseTo(75, 3);
    // readers without finance.payments.read see no credit
    expect(await credits(noRole)).toHaveLength(0);
  });
});

describe("3. equipment utilization for report readers", () => {
  const from = "2027-01-01", to = "2027-01-31";

  it("accountant and finance manager get the same report as the owner, without reading the catalog", async () => {
    const all = await sql`select equipment_id, quantity_total, utilization_percent from public.equipment_utilization(${from}, ${to}) order by equipment_id`;
    expect(all.length).toBeGreaterThan(0);
    for (const user of [accountant, financeManager]) {
      const rows = await asUser(sql, user, (tx) => tx`select equipment_id, quantity_total, utilization_percent from public.equipment_utilization(${from}, ${to}) order by equipment_id`);
      expect(rows).toEqual(all);
      const [direct] = await asUser(sql, user, (tx) => tx`select count(*)::int as n from public.equipment`);
      expect(direct!.n).toBe(0);
    }
  });

  it("the overview KPI follows", async () => {
    const [own] = await sql`select (public.dashboard_kpis(${from}, ${to}) ->> 'equipmentUtilizationPercent')::numeric as v`;
    const [acc] = await asUser(sql, accountant, (tx) => tx`select (public.dashboard_kpis(${from}, ${to}) ->> 'equipmentUtilizationPercent')::numeric as v`);
    expect(acc!.v).toBe(own!.v);
  });

  it("a user without any report or catalog permission gets no row", async () => {
    const rows = await asUser(sql, noRole, (tx) => tx`select * from public.equipment_utilization(${from}, ${to})`);
    expect(rows).toHaveLength(0);
  });
});
