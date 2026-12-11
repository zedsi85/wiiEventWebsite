/**
 * Lifecycle simulation — FINANCE, done by an accountant.
 *
 * Bookkeeping steps run as `accountant`; the spec switches to `finance_manager` only where the accountant is
 * refused (each switch is asserted with a 403 first, so the access rules are part of the test). The last two
 * stages build a factual access matrix for `accountant` and `finance_manager` from real requests.
 *
 * Run: cd apps/admin && NODE_OPTIONS=--experimental-websocket npx playwright test tests/e2e/lifecycle/finance-accountant.spec.ts
 */
import { test } from "@playwright/test";
import { inflateSync } from "node:zlib";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Browser } from "@playwright/test";
import { NAVIGATION } from "../../../src/config/navigation";
import { at, expect, expectPdf, signInAs, sqlQuery, type Actor, type Role } from "./harness";

/* ───────────────────────── helpers ───────────────────────── */

/**
 * Development aid: FIN_SIM_FROM=<n> skips stages below n and resumes from the state the previous run saved
 * (the dev server is shared and slow; a full run takes a while). Without it every stage runs on fresh data.
 */
const ADMIN = process.env.E2E_ADMIN_URL ?? "http://localhost:3000";
// Not under test-results: Playwright empties that folder when a run starts.
const OUT_DIR = process.env.FIN_SIM_OUT ?? path.join(tmpdir(), "wiievent-finance-sim");
const STATE_FILE = path.join(OUT_DIR, "state.json");
const FROM = Number(process.env.FIN_SIM_FROM ?? 0);
const saved: Record<string, any> | null = FROM > 0 && existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : null;
const RUN: number = saved?.run ?? Date.now();
const TAG = `FINSIM-${RUN}`;
/** Decimal amount → integer millimes. */
const M = (v: number | string | null | undefined) => Math.round(Number(v ?? 0) * 1000);
/** Millimes → decimal string with 3 decimals (what the API expects). */
const D = (millimes: number) => (millimes / 1000).toFixed(3);
/** Integer division rounded half up (positive operands). */
const rdiv = (a: number, b: number) => Math.floor((2 * a + b) / (2 * b));

/** Independent line computation (same rule as the business: round each step to the millime). */
function line(qty: number, unitPrice: string, discountPercent = 0, discountAmount = "0", taxPercent = 0) {
  const gross = rdiv(Math.round(qty * 1000) * M(unitPrice), 1000);
  let discount = rdiv(gross * Math.round(discountPercent * 1000), 100_000) + M(discountAmount);
  if (discount > gross) discount = gross;
  const net = gross - discount;
  const tax = rdiv(net * Math.round(taxPercent * 1000), 100_000);
  return { gross, discount, net, tax, total: net + tax };
}
type Line = ReturnType<typeof line>;
const sum = (lines: Line[]) => lines.reduce((a, l) => ({ gross: a.gross + l.gross, discount: a.discount + l.discount, net: a.net + l.net, tax: a.tax + l.tax, total: a.total + l.total }), { gross: 0, discount: 0, net: 0, tax: 0, total: 0 });

/** Same rule as the application: a permission, its domain wildcard or "*" (any-of; no requirement = everyone). */
const allowedBy = (perms: string[], need: string[]) => need.length === 0 || need.some((c) => perms.includes("*") || perms.includes(c) || perms.includes(`${c.split(".")[0]}.*`));

const todayTunis = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** Cheap text extraction for PDFs that use the standard fonts (react-pdf + Helvetica): inflate streams, read TJ/Tj strings. */
function pdfText(buf: Buffer): string {
  const out: string[] = [];
  let pos = 0;
  for (;;) {
    const s = buf.indexOf("stream", pos);
    if (s < 0) break;
    let start = s + 6;
    if (buf[start] === 0x0d) start++;
    if (buf[start] === 0x0a) start++;
    const e = buf.indexOf("endstream", start);
    if (e < 0) break;
    pos = e + 9;
    let content: string;
    try { content = inflateSync(buf.subarray(start, e)).toString("latin1"); } catch { continue; }
    if (!/T[Jj]/.test(content)) continue;
    for (const m of content.matchAll(/\[((?:[^\]\\]|\\.)*)\]\s*TJ|(<[0-9a-fA-F\s]*>|\((?:[^)\\]|\\.)*\))\s*Tj/g)) {
      const body = m[1] ?? m[2] ?? "";
      let piece = "";
      for (const t of body.matchAll(/<([0-9a-fA-F\s]*)>|\(((?:[^)\\]|\\.)*)\)/g)) {
        if (t[1] !== undefined) piece += Buffer.from(t[1].replace(/\s+/g, ""), "hex").toString("latin1");
        else piece += (t[2] ?? "").replace(/\\([()\\])/g, "$1");
      }
      out.push(piece);
    }
  }
  return out.join(" ").replace(/\s+/g, " ");
}
async function downloadPdf(actor: Actor, url: string): Promise<Buffer> {
  const res = await actor.context.request.get(url, { failOnStatusCode: false });
  expect(res.status(), "PDF download").toBe(200);
  return res.body();
}
/** "1 234,567" / "1234.567" style amounts in extracted PDF text → set of millime values present. */
const hasAmount = (text: string, millimes: number) => {
  const compact = text.replace(/[   ]/g, "");
  const fr = D(millimes).replace(".", ",");
  return compact.includes(fr) || compact.includes(D(millimes));
};

/** A tiny valid PDF used as a receipt / supplier bill scan. */
const SCAN_PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n", "latin1");
const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

/** Findings collected while the flow runs (printed at the end, attached to the report). */
const S: Record<string, any> = saved ?? { run: RUN, findings: [] };
const note = (text: string) => { if (!S.findings.includes(text)) S.findings.push(text); console.log(`[finding] ${text}`); };

let acc: Actor, fm: Actor, gm: Actor, rm: Actor, em: Actor, admin: Actor;
/**
 * The dev server is shared with other simulations and stalls or restarts its workers under load. A connection
 * reset, or a request that got no answer within the harness' 90 s, is sent again once the server answers.
 * To keep that safe for writes, every POST carries an Idempotency-Key (create routes replay the stored answer);
 * the other writes used here (PATCH, DELETE, cancel/approve/transition actions) are idempotent by nature.
 */
const TRANSIENT = /ECONNRESET|socket hang up|ECONNREFUSED|ERR_CONNECTION_RESET|ERR_CONNECTION_REFUSED|ERR_EMPTY_RESPONSE|ERR_ABORTED|ERR_NETWORK_IO_SUSPENDED|Timeout \d+ ?ms exceeded/i;
async function retry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); }
    catch (e) {
      if (attempt >= 4 || !TRANSIENT.test(String((e as Error).message))) throw e;
      await new Promise((r) => setTimeout(r, 8000));
    }
  }
}
let postSeq = 0;
function resilient(a: Actor): Actor {
  return {
    ...a,
    get: (p) => retry(() => a.get(p)),
    post: (p, b, o) => { const opts = o ?? { idempotencyKey: `${TAG}-auto-${a.role}-${Date.now()}-${++postSeq}` }; return retry(() => a.post(p, b, opts)); },
    patch: (p, b) => retry(() => a.patch(p, b)), put: (p, b) => retry(() => a.put(p, b)), del: (p) => retry(() => a.del(p)),
    raw: (m, p, b, h) => retry(() => a.raw(m, p, b, h)), expectError: (m, p, st, b) => retry(() => a.expectError(m, p, st, b)), open: (p) => retry(() => a.open(p)), upload: (p, f, x) => retry(() => a.upload(p, f, x)),
  };
}
/**
 * In dev mode the first request to a route compiles it, which under load can exceed the harness' 90 s request
 * timeout. Each stage first sends a harmless GET to the routes it is about to use (a POST-only route answers 405).
 */
const NIL = "00000000-0000-4000-8000-000000000000";
const V1 = "/api/v1";
const ROUTES = {
  invoices: ["/invoices", `/invoices/${NIL}`, `/invoices/${NIL}/items`, `/invoices/${NIL}/items/${NIL}`, `/invoices/${NIL}/issue`, `/invoices/${NIL}/cancel`, `/invoices/${NIL}/send`, `/invoices/${NIL}/pdf`, `/invoices/${NIL}/credit-notes`],
  creditNotes: ["/credit-notes", `/credit-notes/${NIL}`, `/credit-notes/${NIL}/items`, `/credit-notes/${NIL}/items/${NIL}`, `/credit-notes/${NIL}/issue`, `/credit-notes/${NIL}/pdf`],
  payments: ["/payments", "/payments/open-items", `/payments/${NIL}`, `/payments/${NIL}/allocate`, `/payments/${NIL}/cancel`],
  deposits: ["/finance/deposits", `/finance/deposits/${NIL}/settle`, `/rental-orders/${NIL}`],
  expenses: ["/expenses", `/expenses/${NIL}`, `/expenses/${NIL}/transition`, `/expenses/${NIL}/receipt`, "/expenses/categories", `/expenses/categories/${NIL}`, `/expenses/budget-items?projectId=${NIL}`, `/events/projects/${NIL}/profitability`],
  bills: ["/finance/bills", `/finance/bills/${NIL}`, `/finance/bills/${NIL}/approve`, `/finance/bills/${NIL}/reopen`, `/finance/bills/${NIL}/cancel`, `/finance/bills/${NIL}/payments`, `/finance/bills/${NIL}/document`, "/suppliers", "/finance/reports/payables-aging"],
  reports: ["/finance/overview", "/finance/profitability", "/finance/reports/revenue", "/analytics/kpis", "/analytics/receivables-aging", "/finance/accounts", "/finance/tax-rates"],
  setup: ["/users/me", "/finance/tax-rates", "/finance/accounts", "/expenses/categories", "/customers", `/customers/${NIL}`, "/events/projects", `/events/projects/${NIL}/transition`, "/suppliers", "/procurement/orders", "/equipment", "/rentals/requests",
    `/rentals/requests/${NIL}/identify-customer`, `/rentals/requests/${NIL}/quotation`, `/rental-quotations/${NIL}`, `/rental-quotations/${NIL}/send`, `/rental-quotations/${NIL}/accept`, `/rental-quotations/${NIL}/order`, `/rental-orders/${NIL}`],
};
async function warm(a: Actor, ...groups: string[][]) {
  for (const p of groups.flat()) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try { await a.raw("GET", `${V1}${p}`); break; } catch { /* still compiling: ask again */ }
    }
  }
}
/** The login helper waits 60 s for the redirect; under load the first compile of the dashboard can take longer. */
const withTimeout = <T>(p: Promise<T>, ms: number, what: string) => Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${what}: no answer after ${ms / 1000} s`)), ms))]);
async function signIn(browser: Browser, role: Role): Promise<Actor> {
  let last: unknown;
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      // Page navigations have no timeout of their own: a request caught by a dev-server restart would hang the run.
      const actor = await withTimeout(signInAs(browser, role), 240_000, `sign in as ${role}`);
      actor.page.setDefaultNavigationTimeout(45_000); // also bounds the harness' wait for "network idle" on pages that keep a connection open
      return resilient(actor);
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 10_000)); }
  }
  throw last;
}
async function actors(browser: Browser) {
  if (acc) return;
  acc = await signIn(browser, "accountant");
  fm = await signIn(browser, "finance_manager");
  gm = await signIn(browser, "general_manager");
  rm = await signIn(browser, "rental_manager");
  em = await signIn(browser, "event_manager");
  admin = await signIn(browser, "super_admin");
}
const saveState = () => { mkdirSync(OUT_DIR, { recursive: true }); writeFileSync(STATE_FILE, JSON.stringify(S, null, 1)); };
function stage(n: number, title: string, fn: () => Promise<void>) {
  test(`${n}. ${title}`, async ({ browser }) => {
    test.skip(n < FROM, "resumed from the saved state of a previous run");
    await actors(browser);
    await fn();
    saveState();
  });
}

/** Issued manual invoice for the simulation customer (accountant). */
async function mkInvoice(label: string, lines: { description: string; quantity: number; unitPrice: string; taxRateId: string; discountPercent?: number }[], division = "RENTAL", extra: Record<string, unknown> = {}) {
  const id = (await acc.post("/api/v1/invoices", { source: "MANUAL", customerId: S.customer.id, division, notes: `${TAG} ${label}`, ...extra })).data.id as string;
  const items = [];
  for (const l of lines) items.push((await acc.post(`/api/v1/invoices/${id}/items`, l)).data);
  const out = (await acc.post(`/api/v1/invoices/${id}/issue`)).data;
  return { id, number: out.invoice_number as string, items, total: M(out.total), net: M(out.net_total), tax: M(out.tax_total) };
}

const inv = async (a: Actor, id: string) => (await a.get(`/api/v1/invoices/${id}`)).data;
const pay = async (a: Actor, id: string) => (await a.get(`/api/v1/payments/${id}`)).data;
const bill = async (a: Actor, id: string) => (await a.get(`/api/v1/finance/bills/${id}`)).data;

test.describe.serial("Finance lifecycle as accountant", () => {
  // 300 s per stage is not enough on the shared dev server (10+ s per request under load).
  test.setTimeout(2_400_000);

  stage(0, "sign in, reference data and minimal source data", async () => {
    await warm(admin, ROUTES.setup);
    // Reference data as the accountant sees it.
    const rates = (await acc.get("/api/v1/finance/tax-rates?active=true")).data as any[];
    const rate = (pct: number) => rates.find((r) => Number(r.rate_percent) === pct);
    expect(rate(19)?.is_default, "19 % is the default VAT rate").toBe(true);
    for (const pct of [19, 13, 7, 0]) expect(rate(pct), `tax rate ${pct} % exists`).toBeTruthy();
    S.rate = { r19: rate(19).id, r13: rate(13).id, r7: rate(7).id, r0: rate(0).id };
    const accounts = (await acc.get("/api/v1/finance/accounts?active=true")).data as any[];
    S.bank = accounts.find((a) => a.type === "BANK" && a.is_default)?.id ?? accounts.find((a) => a.type === "BANK")?.id;
    S.cash = accounts.find((a) => a.type === "CASH")?.id;
    expect(S.bank, "a bank account exists").toBeTruthy();
    expect(S.cash, "a cash account exists").toBeTruthy();
    const cats = (await acc.get("/api/v1/expenses/categories")).data as any[];
    S.catTransport = cats.find((c) => c.code === "transport")?.id;
    S.catCatering = cats.find((c) => c.code === "catering")?.id;
    expect(S.catTransport && S.catCatering).toBeTruthy();

    // The accountant reads customers but cannot create one: sales/rental staff own the customer file.
    const custBody = {
      type: "COMPANY", displayName: `${TAG} Client SARL`, legalName: `${TAG} Client SARL`, taxId: "1234567A/M/000", email: `client-${RUN}@example.com`, phone: "+21671000111", paymentTermsDays: 30,
      address: undefined, primaryContact: { firstName: "Leila", lastName: "Compta", email: `leila-${RUN}@example.com` },
    };
    await acc.expectError("POST", "/api/v1/customers", 403, custBody);
    S.customer = (await rm.post("/api/v1/customers", custBody)).data;
    expect(S.customer.id).toBeTruthy();
    expect((await acc.get(`/api/v1/customers/${S.customer.id}`)).data.display_name).toBe(custBody.displayName);

    // Event project (cost allocation target), created by the event manager.
    S.project = (await em.post("/api/v1/events/projects", { customerId: S.customer.id, title: `${TAG} Gala`, eventType: "OTHER", startsAt: at(20, 17), endsAt: at(20, 23), city: "Tunis" })).data;
    expect(S.project.id).toBeTruthy();
    await em.post(`/api/v1/events/projects/${S.project.id}/transition`, { status: "BRIEFING" }); // LEAD projects are left out of the profitability list

    // Supplier + a small purchase order for the project (general manager).
    await acc.expectError("POST", "/api/v1/suppliers", 403, { name: "x" });
    S.supplier = (await gm.post("/api/v1/suppliers", { name: `${TAG} Fournisseur`, taxId: "7654321B/M/000", email: `supplier-${RUN}@example.com`, paymentTermsDays: 45, category: "Sound" })).data;
    S.po = (await gm.post("/api/v1/procurement/orders", {
      supplierId: S.supplier.id, eventProjectId: S.project.id,
      items: [{ description: `${TAG} sonorisation sous-traitée`, quantity: 1, unitCost: "1000.000", taxRateId: S.rate.r19 }],
    })).data;
    expect(S.po.id).toBeTruthy();

    // Rental order with a 500.000 security deposit (rental manager: request → quotation → accepted → order).
    const eq = (await rm.get("/api/v1/equipment?pageSize=5")).data as any[];
    const request = (await rm.post("/api/v1/rentals/requests", {
      customerId: S.customer.id, contactName: "Leila Compta", contactEmail: `leila-${RUN}@example.com`, startsAt: at(40, 8), endsAt: at(42, 8),
      items: [{ equipmentId: eq[0].id, quantity: 1 }], notes: TAG,
    })).data;
    await rm.post(`/api/v1/rentals/requests/${request.id}/identify-customer`, { customerId: S.customer.id });
    const quotation = (await rm.post(`/api/v1/rentals/requests/${request.id}/quotation`)).data;
    await rm.patch(`/api/v1/rental-quotations/${quotation.id}`, { depositAmount: "500.000" });
    await rm.post(`/api/v1/rental-quotations/${quotation.id}/send`, { email: `leila-${RUN}@example.com` });
    await rm.post(`/api/v1/rental-quotations/${quotation.id}/accept`, { acceptedByName: "Leila Compta", method: "EMAIL" });
    const order = (await rm.post(`/api/v1/rental-quotations/${quotation.id}/order`)).data;
    S.order = (await acc.get(`/api/v1/rental-orders/${order.id}`)).data;
    expect(S.order.status).toBe("PENDING_PAYMENT");
    expect(M(S.order.deposit_required)).toBe(500_000);
  });

  stage(1, "customer invoices: draft lines, edit, issue, immutability, PDF", async () => {
    await warm(acc, ROUTES.invoices, ["/rental-orders/" + NIL + "/invoices"]);
    // Manual draft (invoices can stand alone: source MANUAL).
    const created = (await acc.post("/api/v1/invoices", { source: "MANUAL", customerId: S.customer.id, division: "RENTAL", notes: `${TAG} facture A` }, { idempotencyKey: `${TAG}-invA` })).data;
    S.invA = created.id;
    let a = await inv(acc, S.invA);
    expect(a.status).toBe("DRAFT");
    expect(a.invoice_number).toBeNull();
    expect(a.payment_terms, "payment terms default from the customer").toContain("30");

    // Issuing an empty draft is refused.
    await acc.expectError("POST", `/api/v1/invoices/${S.invA}/issue`, 409);

    // Four lines: 19 % with a 10 % discount, 13 % with a fixed discount and a fractional quantity, 7 %, exempt.
    const l1 = (await acc.post(`/api/v1/invoices/${S.invA}/items`, { description: "Location écran LED", quantity: 3, unit: "jour", unitPrice: "149.990", discountPercent: 10, taxRateId: S.rate.r19 })).data;
    const l2 = (await acc.post(`/api/v1/invoices/${S.invA}/items`, { description: "Transport", quantity: 2.5, unit: "h", unitPrice: "80.000", discountAmount: "12.345", taxRateId: S.rate.r13 })).data;
    const l3 = (await acc.post(`/api/v1/invoices/${S.invA}/items`, { description: "Prestation technique", quantity: 1, unitPrice: "333.333", taxRateId: S.rate.r7 })).data;
    const l4 = (await acc.post(`/api/v1/invoices/${S.invA}/items`, { description: "Formation exonérée", quantity: 4, unitPrice: "25.000", taxRateId: S.rate.r0 })).data;
    const e1 = line(3, "149.990", 10, "0", 19), e2 = line(2.5, "80.000", 0, "12.345", 13), e3 = line(1, "333.333", 0, "0", 7), e4 = line(4, "25.000", 0, "0", 0);
    expect(e1).toEqual({ gross: 449_970, discount: 44_997, net: 404_973, tax: 76_945, total: 481_918 });
    for (const [got, exp] of [[l1, e1], [l2, e2], [l3, e3], [l4, e4]] as const) {
      expect({ gross: M(got.gross), discount: M(got.discount), net: M(got.net), tax: M(got.tax), total: M(got.total) }, `line "${got.description}"`).toEqual(exp);
    }
    a = await inv(acc, S.invA);
    let exp = sum([e1, e2, e3, e4]);
    expect({ gross: M(a.subtotal), discount: M(a.discount_total), net: M(a.net_total), tax: M(a.tax_total), total: M(a.total) }, "draft totals with 4 lines").toEqual(exp);
    expect(M(a.balance_due)).toBe(exp.total);

    // A line without taxRateId takes the default rate (19 %); an explicit null means no VAT.
    const lDefault = (await acc.post(`/api/v1/invoices/${S.invA}/items`, { description: "Ligne TVA par défaut", quantity: 1, unitPrice: "10.000" })).data;
    expect(Number(lDefault.tax_rate_percent)).toBe(19);
    await acc.del(`/api/v1/invoices/${S.invA}/items/${lDefault.id}`);

    // Edit while draft: change a quantity, drop the exempt line, set dates and notes.
    const l3b = (await acc.patch(`/api/v1/invoices/${S.invA}/items/${l3.id}`, { quantity: 2 })).data;
    const e3b = line(2, "333.333", 0, "0", 7);
    expect(M(l3b.total)).toBe(e3b.total);
    // A PATCH only changes what it sends: renaming line 1 keeps its unit, its 10 % discount and its totals.
    const l1b = (await acc.patch(`/api/v1/invoices/${S.invA}/items/${l1.id}`, { description: "Location écran LED P3" })).data;
    expect({ unit: l1b.unit, discountPercent: Number(l1b.discount_percent), net: M(l1b.net), total: M(l1b.total) }, "partial line update").toEqual({ unit: "jour", discountPercent: 10, net: e1.net, total: e1.total });
    await acc.del(`/api/v1/invoices/${S.invA}/items/${l4.id}`);
    await acc.patch(`/api/v1/invoices/${S.invA}`, { notes: `${TAG} facture A (modifiée)`, internalNotes: "note interne" });
    // An invoice is dated the day it is issued: the API refuses any other issue date (past or future) and a past due date.
    const day = (offset: number) => new Date(Date.parse(`${todayTunis()}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
    for (const issueDate of [day(-30), day(7)]) {
      expect((await acc.expectError("POST", "/api/v1/invoices", 422, { source: "MANUAL", customerId: S.customer.id, division: "RENTAL", issueDate })).message).toMatch(/dated the day it is issued/i);
      await acc.expectError("PATCH", `/api/v1/invoices/${S.invA}`, 422, { issueDate });
    }
    await acc.expectError("PATCH", `/api/v1/invoices/${S.invA}`, 422, { dueDate: day(-1) });
    expect((await inv(acc, S.invA)).issue_date, "a draft carries no issue date").toBeNull();
    // Validation: zero quantity, discount above 100 %.
    await acc.expectError("POST", `/api/v1/invoices/${S.invA}/items`, 422, { description: "x", quantity: 0, unitPrice: "1.000" });
    await acc.expectError("POST", `/api/v1/invoices/${S.invA}/items`, 422, { description: "x", quantity: 1, unitPrice: "1.000", discountPercent: 150 });
    a = await inv(acc, S.invA);
    exp = sum([e1, e2, e3b]);
    S.invATotals = exp;
    expect({ gross: M(a.subtotal), discount: M(a.discount_total), net: M(a.net_total), tax: M(a.tax_total), total: M(a.total) }, "draft totals after edits").toEqual(exp);
    expect(a.invoice_items).toHaveLength(3);
    expect(a.notes).toContain("modifiée");

    // Draft PDF (provisional document).
    const draftPdf = (await acc.get(`/api/v1/invoices/${S.invA}/pdf`)).data;
    await expectPdf(acc, draftPdf.url);

    // The accountant may issue but not cancel (finance.invoices.cancel belongs to the finance manager).
    await acc.expectError("POST", `/api/v1/invoices/${S.invA}/cancel`, 403, { reason: "test" });

    const issued = (await acc.post(`/api/v1/invoices/${S.invA}/issue`)).data;
    expect(issued.status).toBe("ISSUED");
    expect(issued.invoice_number).toMatch(/^FAC-\d{4}-\d{5}$/);
    S.invANumber = issued.invoice_number;
    a = await inv(acc, S.invA);
    expect(a.issue_date).toBe(todayTunis());
    expect(a.due_date, "due date = issue date + 30 days").toBe(new Date(Date.parse(`${a.issue_date}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10));
    expect(a.customer_snapshot, "customer identity frozen on the invoice").toBeTruthy();
    expect(JSON.stringify(a.customer_snapshot)).toContain("1234567A/M/000");
    expect(M(a.total)).toBe(exp.total);

    // Immutable once issued: every edit and the delete are refused, only internal notes may change.
    expect((await acc.expectError("PATCH", `/api/v1/invoices/${S.invA}`, 409, { notes: "changed" })).code).toBe("DOCUMENT_IMMUTABLE");
    await acc.expectError("PATCH", `/api/v1/invoices/${S.invA}`, 409, { dueDate: "2030-01-01" });
    await acc.expectError("PATCH", `/api/v1/invoices/${S.invA}/items/${l1.id}`, 409, { quantity: 1 });
    await acc.expectError("POST", `/api/v1/invoices/${S.invA}/items`, 409, { description: "late", quantity: 1, unitPrice: "1.000" });
    await acc.expectError("DELETE", `/api/v1/invoices/${S.invA}/items/${l1.id}`, 409);
    await acc.expectError("DELETE", `/api/v1/invoices/${S.invA}`, 409);
    await acc.expectError("POST", `/api/v1/invoices/${S.invA}/issue`, 409);
    await acc.patch(`/api/v1/invoices/${S.invA}`, { internalNotes: "relance prévue" });
    a = await inv(acc, S.invA);
    expect(M(a.total)).toBe(exp.total);
    expect(a.invoice_items).toHaveLength(3);
    // Changing the customer's tax id afterwards does not change the issued invoice.
    await rm.patch(`/api/v1/customers/${S.customer.id}`, { taxId: "9999999Z/M/000" });
    expect(JSON.stringify((await inv(acc, S.invA)).customer_snapshot)).toContain("1234567A/M/000");

    // Issued PDF: downloads, carries the number, the total and the amount in French words.
    const pdf = (await acc.get(`/api/v1/invoices/${S.invA}/pdf`)).data;
    expect(pdf.number).toBe(S.invANumber);
    await expectPdf(acc, pdf.url);
    const text = pdfText(await downloadPdf(acc, pdf.url));
    S.invAPdfText = text;
    expect(text.length, "text could be extracted from the invoice PDF").toBeGreaterThan(200);
    expect(text).toContain(S.invANumber);
    expect(hasAmount(text, exp.total), `PDF shows the total ${D(exp.total)}; text: ${text.slice(0, 1500)}`).toBe(true);
    expect(text).toMatch(/Arr[êe]t[ée]e la pr[ée]sente facture/i);

    // Second and third invoices (payment allocation across two invoices; credit notes; cancellation).
    S.B = await mkInvoice("facture B", [
      { description: "Sonorisation", quantity: 2, unitPrice: "450.000", taxRateId: S.rate.r19 },
      { description: "Eclairage", quantity: 1, unitPrice: "200.000", taxRateId: S.rate.r19 },
    ]);
    expect(S.B.total).toBe(line(2, "450.000", 0, "0", 19).total + line(1, "200.000", 0, "0", 19).total); // 1 309.000
    S.C = await mkInvoice("facture C (événement)", [{ description: "Coordination", quantity: 1, unitPrice: "800.000", taxRateId: S.rate.r19 }], "EVENT_PRODUCTION", { eventProjectId: S.project.id });
    expect(S.C.total).toBe(952_000);
    // A draft that is deleted leaves no number behind.
    const tmp = (await acc.post("/api/v1/invoices", { source: "MANUAL", customerId: S.customer.id, division: "RENTAL", notes: `${TAG} brouillon supprimé` })).data.id;
    await acc.post(`/api/v1/invoices/${tmp}/items`, { description: "x", quantity: 1, unitPrice: "5.000" });
    await acc.del(`/api/v1/invoices/${tmp}`);
    await acc.expectError("GET", `/api/v1/invoices/${tmp}`, 404);

    // Invoice created from the rental order (the UI's "from rental order" tab), left as a draft and deleted.
    const fromOrder = await acc.raw("POST", "/api/v1/invoices", { source: "RENTAL_ORDER", rentalOrderId: S.order.id, kind: "FINAL" });
    expect(fromOrder.status, `invoice from rental order: ${fromOrder.text.slice(0, 300)}`).toBeLessThan(300);
    const fo = await inv(acc, fromOrder.json.data.id);
    expect(fo.rental_order_id).toBe(S.order.id);
    expect(M(fo.net_total), "invoice from order copies the order net total").toBe(M(S.order.net_total));
    expect(M(fo.total)).toBe(M(S.order.total));
    // One final invoice per order: a second one would bill every line again.
    expect((await acc.expectError("POST", "/api/v1/invoices", 409, { source: "RENTAL_ORDER", rentalOrderId: S.order.id, kind: "FINAL" })).message).toMatch(/already has a final invoice/i);
    await acc.del(`/api/v1/invoices/${fo.id}`);

    // E-mail the issued invoice (queued in email_logs locally).
    const sent = await acc.raw("POST", `/api/v1/invoices/${S.invA}/send`, { to: [`leila-${RUN}@example.com`], message: "Veuillez trouver votre facture." });
    if (sent.status >= 300) note(`Send invoice by e-mail as accountant → ${sent.status} ${sent.text.slice(0, 200)}`);
    else expect(sent.json.data.number).toBe(S.invANumber);
    // A draft cannot be sent.
    const draftId = (await acc.post("/api/v1/invoices", { source: "MANUAL", customerId: S.customer.id, division: "RENTAL", notes: `${TAG} brouillon non envoyé` })).data.id;
    await acc.expectError("POST", `/api/v1/invoices/${draftId}/send`, 409, { to: ["x@example.com"] });
    await acc.del(`/api/v1/invoices/${draftId}`);

    // List filtered on the customer: three issued invoices, all open.
    const list = await acc.get(`/api/v1/invoices?customerId=${S.customer.id}&pageSize=50`);
    expect(list.total).toBe(3);
    expect(list.data.every((i: any) => i.status === "ISSUED")).toBe(true);
    expect((await acc.get(`/api/v1/invoices?customerId=${S.customer.id}&status=OPEN`)).total).toBe(3);
    expect((await acc.get(`/api/v1/invoices?customerId=${S.customer.id}&status=OVERDUE`)).total).toBe(0);

    await acc.open("/finance/invoices");
    await acc.open(`/finance/invoices?customerId=${S.customer.id}`);
    await acc.open("/finance/invoices/new");
    await acc.open(`/finance/invoices/new?customerId=${S.customer.id}`);
    await acc.open(`/finance/invoices/${S.invA}`);
    await expect(acc.page.getByText(S.invANumber).first()).toBeVisible();
  });

  stage(2, "payments: partial, settle, over-payment, methods, two-invoice allocation, cancellation", async () => {
    await warm(acc, ROUTES.payments, ROUTES.invoices.slice(0, 2));
    const totalA = S.invATotals.total as number;
    // Partial payment in cash.
    const p1 = (await acc.post("/api/v1/payments", {
      direction: "INBOUND", method: "CASH", amount: "200.000", customerId: S.customer.id, accountId: S.cash, reference: `${TAG}-P1`, allocations: [{ invoiceId: S.invA, amount: "200.000" }],
    }, { idempotencyKey: `${TAG}-P1` })).data;
    S.p1 = p1.id;
    expect(p1.payment_number).toMatch(/^PAY-/);
    expect(p1.status).toBe("CONFIRMED");
    // Idempotent replay does not create a second payment.
    const replay = (await acc.post("/api/v1/payments", {
      direction: "INBOUND", method: "CASH", amount: "200.000", customerId: S.customer.id, accountId: S.cash, reference: `${TAG}-P1`, allocations: [{ invoiceId: S.invA, amount: "200.000" }],
    }, { idempotencyKey: `${TAG}-P1` })).data;
    expect(replay.id).toBe(p1.id);
    let a = await inv(acc, S.invA);
    expect(a.status).toBe("PARTIALLY_PAID");
    expect(M(a.paid_total)).toBe(200_000);
    expect(M(a.balance_due)).toBe(totalA - 200_000);
    let p = await pay(acc, S.p1);
    expect(M(p.allocated_total)).toBe(200_000);
    expect(p.ledger).toHaveLength(1);
    expect(p.ledger[0].type).toBe("PAYMENT_IN");
    expect(M(p.ledger[0].amount)).toBe(200_000);
    expect(p.ledger[0].account_id).toBe(S.cash);

    // Over-payment: allocating more than the balance is refused, and nothing is recorded.
    const before = (await acc.get(`/api/v1/payments?customerId=${S.customer.id}`)).total;
    const over = await acc.expectError("POST", "/api/v1/payments", 409, {
      direction: "INBOUND", method: "CHEQUE", amount: D(totalA), customerId: S.customer.id, allocations: [{ invoiceId: S.invA, amount: D(totalA - 200_000 + 1) }],
    });
    expect(over.message).toMatch(/exceed/i);
    // Allocations above the payment amount are a validation error.
    await acc.expectError("POST", "/api/v1/payments", 422, { direction: "INBOUND", method: "CASH", amount: "10.000", customerId: S.customer.id, allocations: [{ invoiceId: S.invA, amount: "10.001" }] });
    await acc.expectError("POST", "/api/v1/payments", 422, { direction: "INBOUND", method: "CASH", amount: "0", customerId: S.customer.id });
    await acc.expectError("POST", "/api/v1/payments", 422, { direction: "INBOUND", method: "CASH", amount: "10.000" });
    expect((await acc.get(`/api/v1/payments?customerId=${S.customer.id}`)).total, "refused payments leave no row").toBe(before);
    expect(M((await inv(acc, S.invA)).paid_total)).toBe(200_000);

    // One cheque settles invoice A and pays 300.000 on invoice B.
    const restA = totalA - 200_000;
    const p2 = (await acc.post("/api/v1/payments", {
      direction: "INBOUND", method: "CHEQUE", amount: D(restA + 300_000), customerId: S.customer.id, accountId: S.bank, reference: `${TAG}-CHQ-0001`,
      allocations: [{ invoiceId: S.invA, amount: D(restA) }, { invoiceId: S.B.id, amount: "300.000" }],
    })).data;
    S.p2 = p2.id;
    a = await inv(acc, S.invA);
    expect(a.status).toBe("PAID");
    expect(M(a.balance_due)).toBe(0);
    expect(a.paid_at).toBeTruthy();
    let b = await inv(acc, S.B.id);
    expect(b.status).toBe("PARTIALLY_PAID");
    expect(M(b.balance_due)).toBe(S.B.total - 300_000);
    // A paid invoice takes no more money.
    await acc.expectError("POST", "/api/v1/payments", 409, { direction: "INBOUND", method: "CASH", amount: "1.000", customerId: S.customer.id, allocations: [{ invoiceId: S.invA, amount: "1.000" }] });

    // Advance by bank transfer with no allocation, allocated later to invoice B.
    const p3 = (await acc.post("/api/v1/payments", { direction: "INBOUND", method: "BANK_TRANSFER", amount: "150.000", customerId: S.customer.id, reference: `${TAG}-VIR-1`, receivedAt: todayTunis() })).data;
    S.p3 = p3.id;
    expect(p3.account_id, "payment without account goes to the default account").toBe(S.bank);
    let open = (await acc.get(`/api/v1/payments/open-items?customerId=${S.customer.id}`)).data;
    expect(open.invoices.map((i: any) => i.id).sort()).toEqual([S.B.id, S.C.id].sort());
    expect(open.unallocatedPayments.map((x: any) => x.id)).toEqual([S.p3]);
    expect((await acc.get(`/api/v1/payments?customerId=${S.customer.id}&unallocated=true`)).data.map((x: any) => x.id)).toEqual([S.p3]);
    await acc.post(`/api/v1/payments/${S.p3}/allocate`, { invoiceId: S.B.id, amount: "100.000" });
    await acc.expectError("POST", `/api/v1/payments/${S.p3}/allocate`, 409, { invoiceId: S.B.id, amount: "50.001" }); // only 50.000 left on the payment
    b = await inv(acc, S.B.id);
    expect(M(b.paid_total)).toBe(400_000);
    expect(M((await pay(acc, S.p3)).allocated_total)).toBe(100_000);

    // Cancel the cheque (bounced): both invoices roll back, the ledger entry disappears.
    await acc.expectError("POST", `/api/v1/payments/${S.p2}/cancel`, 422, { reason: "" });
    const cancelled = (await acc.post(`/api/v1/payments/${S.p2}/cancel`, { reason: "Chèque sans provision" })).data;
    expect(cancelled.status).toBe("CANCELLED");
    p = await pay(acc, S.p2);
    expect(p.status).toBe("CANCELLED");
    expect(p.payment_allocations).toHaveLength(0);
    expect(p.ledger).toHaveLength(0);
    expect(M(p.allocated_total)).toBe(0);
    a = await inv(acc, S.invA);
    expect(a.status, "invoice A back to partially paid").toBe("PARTIALLY_PAID");
    expect(M(a.paid_total)).toBe(200_000);
    expect(M(a.balance_due)).toBe(restA);
    b = await inv(acc, S.B.id);
    expect(b.status).toBe("PARTIALLY_PAID");
    expect(M(b.paid_total)).toBe(100_000);
    expect(M(b.balance_due)).toBe(S.B.total - 100_000);
    // Cancelling twice is harmless; a cancelled payment cannot be allocated.
    expect((await acc.post(`/api/v1/payments/${S.p2}/cancel`, { reason: "again" })).data.status).toBe("CANCELLED");
    await acc.expectError("POST", `/api/v1/payments/${S.p2}/allocate`, 409, { invoiceId: S.B.id, amount: "1.000" });
    expect(M((await inv(acc, S.B.id)).paid_total)).toBe(100_000);

    // Settle invoice A for good by bank transfer.
    const p4 = (await acc.post("/api/v1/payments", { direction: "INBOUND", method: "BANK_TRANSFER", amount: D(restA), customerId: S.customer.id, reference: `${TAG}-VIR-2`, allocations: [{ invoiceId: S.invA, amount: D(restA) }] })).data;
    S.p4 = p4.id;
    a = await inv(acc, S.invA);
    expect(a.status).toBe("PAID");
    expect(M(a.paid_total)).toBe(totalA);
    expect(a.payment_allocations.filter((x: any) => x.payment.status === "CONFIRMED")).toHaveLength(2);

    // Outbound payments cannot be allocated to customer invoices.
    await acc.expectError("POST", "/api/v1/payments", 422, { direction: "OUTBOUND", method: "CASH", amount: "5.000", customerId: S.customer.id, allocations: [{ invoiceId: S.B.id, amount: "5.000" }] });

    // List: 4 payments for the customer, 3 confirmed (200 + 150 + restA), one per method.
    const list = (await acc.get(`/api/v1/payments?customerId=${S.customer.id}&pageSize=50`)).data as any[];
    expect(list).toHaveLength(4);
    const confirmed = list.filter((x) => x.status === "CONFIRMED");
    expect(confirmed.reduce((s, x) => s + M(x.amount), 0)).toBe(200_000 + 150_000 + restA);
    expect(new Set(list.map((x) => x.method))).toEqual(new Set(["CASH", "CHEQUE", "BANK_TRANSFER"]));
    expect((await acc.get(`/api/v1/payments?customerId=${S.customer.id}&method=CHEQUE&status=CANCELLED`)).total).toBe(1);
    S.inboundConfirmed = 200_000 + 150_000 + restA;

    await acc.open("/finance/payments");
    await acc.open(`/finance/payments/${S.p1}`);
    await acc.open(`/finance/payments/${S.p2}`); // cancelled
    await acc.open(`/finance/invoices/${S.invA}`); // paid
  });

  stage(3, "credit notes: partial and full, PDF, balance due and receivables", async () => {
    await warm(acc, ROUTES.creditNotes, ROUTES.invoices, ROUTES.payments.slice(0, 1));
    const openBalance = async () => ((await acc.get(`/api/v1/invoices?customerId=${S.customer.id}&status=OPEN&pageSize=50`)).data as any[]).reduce((s, i) => s + M(i.balance_due), 0);
    // Receivables of the customer before: B (1 309.000 − 100.000 paid) + C (952.000).
    expect(await openBalance()).toBe(S.B.total - 100_000 + S.C.total);

    // Partial credit note on B from one invoice line (Eclairage 200.000 HT → 238.000 TTC), then halved while draft.
    await acc.expectError("POST", `/api/v1/invoices/${S.B.id}/credit-notes`, 422, { reason: "x", mode: "LINES", itemIds: [] });
    const cn1 = (await acc.post(`/api/v1/invoices/${S.B.id}/credit-notes`, { reason: "Projecteur défectueux", mode: "LINES", itemIds: [S.B.items[1].id] }, { idempotencyKey: `${TAG}-cn1` })).data;
    S.cn1 = cn1.id;
    let c = (await acc.get(`/api/v1/credit-notes/${S.cn1}`)).data;
    expect(c.status).toBe("DRAFT");
    expect(c.credit_note_number).toBeNull();
    expect(c.credit_note_items).toHaveLength(1);
    expect(M(c.total)).toBe(238_000);
    // A draft credit note does not touch the invoice yet.
    expect(M((await inv(acc, S.B.id)).credited_total)).toBe(0);
    await acc.patch(`/api/v1/credit-notes/${S.cn1}/items/${c.credit_note_items[0].id}`, { quantity: 0.5 });
    c = (await acc.get(`/api/v1/credit-notes/${S.cn1}`)).data;
    expect({ net: M(c.net_total), tax: M(c.tax_total), total: M(c.total) }).toEqual({ net: 100_000, tax: 19_000, total: 119_000 });
    await expectPdf(acc, (await acc.get(`/api/v1/credit-notes/${S.cn1}/pdf`)).data.url); // draft PDF
    const issued = (await acc.post(`/api/v1/credit-notes/${S.cn1}/issue`)).data;
    expect(issued.credit_note_number).toMatch(/^AV-\d{4}-\d{5}$/);
    expect(issued.status).toBe("APPLIED");
    expect(issued.issue_date).toBe(todayTunis());
    S.cn1Number = issued.credit_note_number;
    let b = await inv(acc, S.B.id);
    expect(M(b.credited_total)).toBe(119_000);
    expect(M(b.paid_total)).toBe(100_000);
    expect(M(b.balance_due)).toBe(S.B.total - 100_000 - 119_000);
    expect(b.status).toBe("PARTIALLY_PAID");
    expect(M(b.total), "the invoice total itself never changes").toBe(S.B.total);
    // Issued credit notes are immutable.
    await acc.expectError("PATCH", `/api/v1/credit-notes/${S.cn1}/items/${c.credit_note_items[0].id}`, 409, { quantity: 1 });
    await acc.expectError("POST", `/api/v1/credit-notes/${S.cn1}/items`, 409, { description: "late", quantity: 1, unitPrice: "1.000" });
    await acc.expectError("DELETE", `/api/v1/credit-notes/${S.cn1}`, 409);
    await acc.expectError("POST", `/api/v1/credit-notes/${S.cn1}/issue`, 409);
    // PDF "Avoir": number, invoice reference, total, amount in words.
    const pdf = (await acc.get(`/api/v1/credit-notes/${S.cn1}/pdf`)).data;
    expect(pdf.number).toBe(S.cn1Number);
    await expectPdf(acc, pdf.url);
    const text = pdfText(await downloadPdf(acc, pdf.url));
    expect(text).toContain(S.cn1Number);
    expect(text, "credit note PDF references the invoice").toContain(S.B.number);
    expect(hasAmount(text, 119_000), `credit note PDF shows 119,000; text: ${text.slice(0, 1200)}`).toBe(true);
    expect(text.toLowerCase()).toContain("cent dix-neuf dinars");

    // A credit note above the invoice total is refused at issue; the draft is deleted.
    const tooBig = (await acc.post(`/api/v1/invoices/${S.B.id}/credit-notes`, { reason: "trop", mode: "CUSTOM", items: [{ description: "Remise exceptionnelle", quantity: 1, unitPrice: "1300.000", taxRatePercent: 0 }] })).data;
    expect((await acc.expectError("POST", `/api/v1/credit-notes/${tooBig.id}/issue`, 409)).message).toMatch(/exceed/i);
    await acc.del(`/api/v1/credit-notes/${tooBig.id}`);
    expect(M((await inv(acc, S.B.id)).credited_total)).toBe(119_000);
    // Payments are still capped by the reduced balance.
    await acc.expectError("POST", "/api/v1/payments", 409, { direction: "INBOUND", method: "CASH", amount: D(S.B.total - 100_000), customerId: S.customer.id, allocations: [{ invoiceId: S.B.id, amount: D(S.B.total - 100_000) }] });

    // Full credit note on the unpaid invoice C: nothing left to collect.
    const cn2 = (await acc.post(`/api/v1/invoices/${S.C.id}/credit-notes`, { reason: "Prestation annulée", mode: "FULL" })).data;
    S.cn2 = cn2.id;
    expect(M((await acc.get(`/api/v1/credit-notes/${S.cn2}`)).data.total)).toBe(S.C.total);
    const issued2 = (await acc.post(`/api/v1/credit-notes/${S.cn2}/issue`)).data;
    S.cn2Number = issued2.credit_note_number;
    const cInv = await inv(acc, S.C.id);
    expect(M(cInv.credited_total)).toBe(S.C.total);
    expect(M(cInv.balance_due)).toBe(0);
    expect(cInv.status, "a fully credited invoice is closed").toBe("PAID");
    await acc.expectError("POST", "/api/v1/payments", 409, { direction: "INBOUND", method: "CASH", amount: "1.000", customerId: S.customer.id, allocations: [{ invoiceId: S.C.id, amount: "1.000" }] });

    // Credit notes only apply to issued invoices.
    const draft = (await acc.post("/api/v1/invoices", { source: "MANUAL", customerId: S.customer.id, division: "RENTAL", notes: `${TAG} brouillon pour avoir` })).data.id;
    await acc.post(`/api/v1/invoices/${draft}/items`, { description: "x", quantity: 1, unitPrice: "5.000" });
    await acc.expectError("POST", `/api/v1/invoices/${draft}/credit-notes`, 409, { reason: "x", mode: "FULL" });
    await acc.del(`/api/v1/invoices/${draft}`);

    // Crediting an invoice that was already paid (invoice D: 119.000, 50.000 paid, fully credited).
    S.Dinv = await mkInvoice("facture D (payée puis créditée)", [{ description: "Câblage", quantity: 1, unitPrice: "100.000", taxRateId: S.rate.r19 }]);
    S.p5 = (await acc.post("/api/v1/payments", { direction: "INBOUND", method: "CASH", amount: "50.000", customerId: S.customer.id, accountId: S.cash, reference: `${TAG}-P5`, allocations: [{ invoiceId: S.Dinv.id, amount: "50.000" }] })).data.id;
    const cn3 = (await acc.post(`/api/v1/invoices/${S.Dinv.id}/credit-notes`, { reason: "Annulation après acompte", mode: "FULL" })).data;
    S.cn3 = cn3.id;
    await acc.post(`/api/v1/credit-notes/${S.cn3}/issue`);
    // Customer credit: the invoice is closed at zero and the 50.000 already paid goes back to its payment,
    // where it stays as unallocated credit (never a negative balance).
    let d = await inv(acc, S.Dinv.id);
    S.dBalance = M(d.balance_due);
    expect({ status: d.status, paid: M(d.paid_total), credited: M(d.credited_total), balance: M(d.balance_due) }, "invoice D after a full credit note").toEqual({ status: "PAID", paid: 0, credited: 119_000, balance: 0 });
    let p5 = await pay(acc, S.p5);
    expect({ status: p5.status, allocated: M(p5.allocated_total), credit: M(p5.available_credit) }).toEqual({ status: "CONFIRMED", allocated: 0, credit: 50_000 });
    expect(p5.ledger, "the money was received: the ledger line stays").toHaveLength(1);
    // Visible in finance: the customer's credit is the released 50.000 plus the 50.000 left on the advance P3.
    let credit = (await acc.get(`/api/v1/finance/customer-credits?customerId=${S.customer.id}`)).data;
    expect(M(credit.balance)).toBe(100_000);
    expect(credit.credits.map((c: any) => c.payment_id).sort()).toEqual([S.p3, S.p5].sort());
    expect(M((await acc.get(`/api/v1/payments/open-items?customerId=${S.customer.id}`)).data.creditBalance)).toBe(100_000);
    expect((await acc.get(`/api/v1/payments?customerId=${S.customer.id}&unallocated=true`)).data.map((x: any) => x.id).sort()).toEqual([S.p3, S.p5].sort());
    // Refund part of it: an outbound payment linked to the original one; never more than what is available.
    await acc.expectError("POST", `/api/v1/payments/${S.p5}/refund`, 422, { amount: "50.001", reason: "trop" });
    await acc.expectError("POST", `/api/v1/payments/${S.p5}/refund`, 422, { amount: "10.000" }); // a reason is required
    const refund = (await acc.post(`/api/v1/payments/${S.p5}/refund`, { amount: "30.000", method: "CASH", accountId: S.cash, reason: "Remboursement partiel du trop-perçu" })).data;
    S.refund1 = refund.id;
    expect({ direction: refund.direction, status: refund.status, amount: M(refund.amount) }).toEqual({ direction: "OUTBOUND", status: "CONFIRMED", amount: 30_000 });
    const refundDetail = await pay(acc, S.refund1);
    expect(refundDetail.refund_of?.id).toBe(S.p5);
    expect({ type: refundDetail.ledger[0].type, amount: M(refundDetail.ledger[0].amount) }).toEqual({ type: "PAYMENT_OUT", amount: -30_000 });
    p5 = await pay(acc, S.p5);
    expect({ refunded: M(p5.refunded_total), credit: M(p5.available_credit) }).toEqual({ refunded: 30_000, credit: 20_000 });
    // What was refunded cannot be allocated again, and the payment cannot be cancelled under its refund.
    await acc.expectError("POST", `/api/v1/payments/${S.p5}/allocate`, 409, { invoiceId: S.B.id, amount: "20.001" });
    await acc.expectError("POST", `/api/v1/payments/${S.p5}/cancel`, 409, { reason: "erreur" });
    // The refund transfer bounces: cancelling it gives the credit back.
    await acc.post(`/api/v1/payments/${S.refund1}/cancel`, { reason: "Remboursement rejeté par la banque" });
    expect(M((await pay(acc, S.p5)).available_credit)).toBe(50_000);
    // Apply the credit to another invoice of the customer (invoice B) instead.
    await acc.post(`/api/v1/payments/${S.p5}/allocate`, { invoiceId: S.B.id, amount: "50.000" });
    expect(M((await inv(acc, S.B.id)).balance_due), "B: 1 309 − 100 − 50 paid − 119 credited").toBe(1_040_000);
    credit = (await acc.get(`/api/v1/finance/customer-credits?customerId=${S.customer.id}`)).data;
    expect({ balance: M(credit.balance), payments: credit.credits.map((c: any) => c.payment_id) }).toEqual({ balance: 50_000, payments: [S.p3] });
    d = await inv(acc, S.Dinv.id);
    expect(M(d.balance_due)).toBe(0);
    await acc.open(`/finance/payments/${S.p5}`);
    await acc.open(`/finance/invoices?customerId=${S.customer.id}`);
    await expect(acc.page.getByText("Customer credit").first()).toBeVisible();

    // Lists and receivables after the credit notes: only B is still open, for 1 040.000.
    const cns = await acc.get(`/api/v1/credit-notes?customerId=${S.customer.id}&pageSize=50`);
    expect(cns.data.filter((x: any) => x.status === "APPLIED").map((x: any) => x.id).sort()).toEqual([S.cn1, S.cn2, S.cn3].sort());
    const afterOpen = (await acc.get(`/api/v1/invoices?customerId=${S.customer.id}&status=OPEN&pageSize=50`)).data as any[];
    expect(afterOpen.filter((i) => i.id !== S.Dinv.id).map((i) => i.id)).toEqual([S.B.id]);
    expect(M(afterOpen.find((i) => i.id === S.B.id).balance_due)).toBe(1_040_000);

    await acc.open(`/finance/credit-notes/${S.cn1}`);
    await expect(acc.page.getByText(S.cn1Number).first()).toBeVisible();
    await acc.open(`/finance/credit-notes/${S.cn2}`);
    await acc.open(`/finance/invoices/${S.B.id}`);
    await acc.open(`/finance/invoices/${S.C.id}`);
  });

  stage(4, "rental deposit: received, partially retained, refunded", async () => {
    await warm(acc, ROUTES.deposits, ROUTES.payments);
    let deps = (await acc.get(`/api/v1/finance/deposits?customerId=${S.customer.id}`)).data as any[];
    expect(deps).toHaveLength(1);
    S.deposit = deps[0].id;
    expect(deps[0].status).toBe("PENDING");
    expect(M(deps[0].amount)).toBe(500_000);
    expect(deps[0].order.id).toBe(S.order.id);
    await acc.open("/finance/deposits");

    // A pending deposit cannot be settled.
    await acc.expectError("POST", `/api/v1/finance/deposits/${S.deposit}/settle`, 409, { retainAmount: "0" });

    // The receipt must be for the deposit amount: a 300.000 receipt on a 500.000 deposit must not mark it as held.
    const wrong = await acc.raw("POST", "/api/v1/payments", { direction: "INBOUND", method: "CASH", amount: "300.000", customerId: S.customer.id, rentalOrderId: S.order.id, rentalDepositId: S.deposit, accountId: S.cash, reference: `${TAG}-DEP-WRONG` });
    expect(wrong.status, `partial deposit receipt must be refused, got ${wrong.status} ${wrong.text.slice(0, 200)}`).toBe(422);
    expect((await acc.get(`/api/v1/finance/deposits?customerId=${S.customer.id}`)).data[0].status).toBe("PENDING");

    // Receipt through the payments dialog route (the accountant's path), in cash.
    const receipt = (await acc.post("/api/v1/payments", { direction: "INBOUND", method: "CASH", amount: "500.000", customerId: S.customer.id, rentalOrderId: S.order.id, rentalDepositId: S.deposit, accountId: S.cash, reference: `${TAG}-DEP` })).data;
    S.depPay = receipt.id;
    deps = (await acc.get(`/api/v1/finance/deposits?customerId=${S.customer.id}&status=HELD`)).data;
    expect(deps).toHaveLength(1);
    expect(deps[0].payment_id).toBe(S.depPay);
    expect(deps[0].method).toBe("CASH");
    const depPayment = await pay(acc, S.depPay);
    expect(depPayment.ledger[0].type, "deposits are booked apart from revenue").toBe("DEPOSIT_IN");
    expect(M(depPayment.ledger[0].amount)).toBe(500_000);
    expect((await acc.get(`/api/v1/rental-orders/${S.order.id}`)).data.deposit_status).toBe("HELD");
    // The deposit is not a customer payment: it is neither unallocated cash nor allocatable to an invoice.
    expect((await acc.get(`/api/v1/payments/open-items?customerId=${S.customer.id}`)).data.unallocatedPayments.map((x: any) => x.id)).not.toContain(S.depPay);
    // A deposit already held cannot be received twice, and its receipt cannot be cancelled like a normal payment.
    const twice = await acc.raw("POST", "/api/v1/payments", { direction: "INBOUND", method: "CASH", amount: "500.000", customerId: S.customer.id, rentalOrderId: S.order.id, rentalDepositId: S.deposit, accountId: S.cash, reference: `${TAG}-DEP-TWICE` });
    expect(twice.status, `second receipt of the same deposit must be refused, got ${twice.status} ${twice.text.slice(0, 200)}`).toBe(409);
    await acc.expectError("POST", `/api/v1/payments/${S.depPay}/cancel`, 409, { reason: "erreur" });

    // Settlement: 120.000 retained for damage, 380.000 refunded by bank transfer.
    await acc.expectError("POST", `/api/v1/finance/deposits/${S.deposit}/settle`, 422, { retainAmount: "500.001" });
    const settled = (await acc.post(`/api/v1/finance/deposits/${S.deposit}/settle`, { retainAmount: "120.000", reason: "Pied de projecteur cassé", refundMethod: "BANK_TRANSFER", accountId: S.bank })).data;
    expect(settled.status).toBe("PARTIALLY_RETAINED");
    expect(M(settled.retained_amount)).toBe(120_000);
    expect(M(settled.refunded_amount)).toBe(380_000);
    expect(settled.refund_payment_id).toBeTruthy();
    S.depRefund = settled.refund_payment_id;
    const refund = await pay(acc, S.depRefund);
    expect(refund.direction).toBe("OUTBOUND");
    expect(M(refund.amount)).toBe(380_000);
    expect(refund.customer?.id).toBe(S.customer.id);
    expect(refund.ledger[0].type).toBe("DEPOSIT_OUT");
    expect(M(refund.ledger[0].amount)).toBe(-380_000);
    expect((await acc.get(`/api/v1/rental-orders/${S.order.id}`)).data.deposit_status).toBe("PARTIALLY_RETAINED");
    // Settled once only.
    await acc.expectError("POST", `/api/v1/finance/deposits/${S.deposit}/settle`, 409, { retainAmount: "0" });
    const tx = await sqlQuery<{ type: string; amount: string }>("select type, amount from public.deposit_transactions where rental_deposit_id = $1 order by occurred_at, type", [S.deposit]);
    expect(tx.map((t) => `${t.type}:${M(t.amount)}`).sort()).toEqual(["RECEIVED:500000", "REFUNDED:380000", "RETAINED:120000"]);

    await acc.open("/finance/deposits");
    await acc.open(`/finance/deposits?customerId=${S.customer.id}`);
    await acc.open(`/finance/payments/${S.depPay}`);
    await acc.open(`/finance/payments/${S.depRefund}`);
  });

  stage(5, "expenses: receipt, category, submit / approve / pay, allocation to the event project", async () => {
    await warm(acc, ROUTES.expenses);
    const costBefore = M((await acc.get(`/api/v1/events/projects/${S.project.id}/profitability`)).data.actualCost);
    expect(costBefore).toBe(0);

    // Draft expense for the project: 84.034 HT + 15.966 TVA = 100.000 TTC.
    const e = (await acc.post("/api/v1/expenses", {
      categoryId: S.catTransport, description: `${TAG} carburant camion`, amount: "84.034", taxAmount: "15.966", expenseDate: todayTunis(), supplierId: S.supplier.id, eventProjectId: S.project.id, notes: TAG,
    }, { idempotencyKey: `${TAG}-exp1` })).data;
    S.exp1 = e.id;
    expect(e.status).toBe("DRAFT");
    expect(e.expense_number).toMatch(/^EXP-/);
    expect(M(e.total)).toBe(100_000);
    expect(e.event_project?.id).toBe(S.project.id);

    // Receipt upload (PDF), replaced by an image; other file types are refused.
    await acc.upload(`/api/v1/expenses/${S.exp1}/receipt`, { name: "reçu carburant.pdf", mimeType: "application/pdf", buffer: SCAN_PDF });
    const first = (await acc.get(`/api/v1/expenses/${S.exp1}`)).data.receipt_path;
    expect(first).toContain(`expenses/${S.exp1}/`);
    await acc.upload(`/api/v1/expenses/${S.exp1}/receipt`, { name: "recu.png", mimeType: "image/png", buffer: PNG_1PX });
    const receipt = (await acc.get(`/api/v1/expenses/${S.exp1}/receipt`)).data;
    const dl = await acc.context.request.get(receipt.url);
    expect(dl.status()).toBe(200);
    expect((await dl.body()).equals(PNG_1PX), "the stored receipt is the file that was uploaded").toBe(true);
    const badUpload = await acc.context.request.post(`${ADMIN}/api/v1/expenses/${S.exp1}/receipt`, { multipart: { file: { name: "virus.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") } }, failOnStatusCode: false });
    expect(badUpload.status()).toBe(422);

    // Categorise (transport → catering) and fix the amount while it is still a draft.
    const patched = (await acc.patch(`/api/v1/expenses/${S.exp1}`, { categoryId: S.catCatering, amount: "168.067", taxAmount: "31.933" })).data;
    expect(patched.category.code).toBe("catering");
    expect(M(patched.total)).toBe(200_000);
    const noted = (await acc.patch(`/api/v1/expenses/${S.exp1}`, { notes: `${TAG} plein du camion` })).data;
    expect({ amount: M(noted.amount), tax: M(noted.tax_amount), total: M(noted.total) }, "a notes-only update keeps the amounts").toEqual({ amount: 168_067, tax: 31_933, total: 200_000 });

    // Transitions: a draft cannot be paid; the accountant submits but cannot approve, reject or pay.
    await fm.expectError("POST", `/api/v1/expenses/${S.exp1}/transition`, 409, { status: "PAID" });
    expect((await acc.post(`/api/v1/expenses/${S.exp1}/transition`, { status: "SUBMITTED" })).data.status).toBe("SUBMITTED");
    for (const status of ["APPROVED", "REJECTED", "PAID"]) {
      const r = await acc.expectError("POST", `/api/v1/expenses/${S.exp1}/transition`, 403, { status, reason: "x" });
      expect(r.code).toBe("FORBIDDEN");
    }
    // Withdraw and resubmit (accountant), still no cost on the project.
    expect((await acc.post(`/api/v1/expenses/${S.exp1}/transition`, { status: "DRAFT" })).data.status).toBe("DRAFT");
    expect((await acc.post(`/api/v1/expenses/${S.exp1}/transition`, { status: "SUBMITTED" })).data.status).toBe("SUBMITTED");
    expect(M((await acc.get(`/api/v1/events/projects/${S.project.id}/profitability`)).data.actualCost)).toBe(0);

    // SWITCH → finance_manager approves: the net amount becomes an actual cost of the project.
    const approved = (await fm.post(`/api/v1/expenses/${S.exp1}/transition`, { status: "APPROVED" })).data;
    expect(approved.status).toBe("APPROVED");
    expect(approved.approved_at).toBeTruthy();
    let prof = (await acc.get(`/api/v1/events/projects/${S.project.id}/profitability`)).data;
    expect(M(prof.actualCost), "approved expense (HT) allocated to the project").toBe(168_067);
    expect(M(prof.costBreakdown.EXPENSE)).toBe(168_067);
    // Approved expenses are frozen for the accountant.
    await acc.expectError("PATCH", `/api/v1/expenses/${S.exp1}`, 409, { amount: "1.000" });
    await acc.expectError("DELETE", `/api/v1/expenses/${S.exp1}`, 409);

    // SWITCH → finance_manager pays from the cash box: ledger entry of −200.000.
    const paid = (await fm.post(`/api/v1/expenses/${S.exp1}/transition`, { status: "PAID", accountId: S.cash })).data;
    expect(paid.status).toBe("PAID");
    expect(paid.paid_at).toBeTruthy();
    expect(paid.paid_from_account_id).toBe(S.cash);
    const led = await sqlQuery<{ type: string; amount: string; account_id: string }>("select type, amount, account_id from public.financial_transactions where reference_type = 'EXPENSE' and reference_id = $1", [S.exp1]);
    expect(led).toHaveLength(1);
    expect(led[0].type).toBe("EXPENSE");
    expect(M(led[0].amount)).toBe(-200_000);
    expect(led[0].account_id).toBe(S.cash);
    await fm.expectError("POST", `/api/v1/expenses/${S.exp1}/transition`, 409, { status: "APPROVED" }); // paid is final
    expect(M((await acc.get(`/api/v1/events/projects/${S.project.id}/profitability`)).data.actualCost)).toBe(168_067);

    // Second expense (overhead, no project): submitted at creation, rejected with a reason, corrected, deleted.
    const e2 = (await acc.post("/api/v1/expenses", { categoryId: S.catTransport, description: `${TAG} taxi sans justificatif`, amount: "40.000", submit: true })).data;
    S.exp2 = e2.id;
    expect(e2.status).toBe("SUBMITTED");
    await fm.expectError("POST", `/api/v1/expenses/${S.exp2}/transition`, 422, { status: "REJECTED" });
    const rejected = (await fm.post(`/api/v1/expenses/${S.exp2}/transition`, { status: "REJECTED", reason: "Justificatif manquant" })).data;
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.rejection_reason).toBe("Justificatif manquant");
    await acc.patch(`/api/v1/expenses/${S.exp2}`, { notes: "justificatif introuvable" });
    await acc.del(`/api/v1/expenses/${S.exp2}`);
    await acc.expectError("GET", `/api/v1/expenses/${S.exp2}`, 404);

    // Third expense stays approved-unpaid (an overhead: approved cost with no project).
    const e3 = (await acc.post("/api/v1/expenses", { categoryId: S.catTransport, description: `${TAG} péage`, amount: "10.000", taxAmount: "1.900", submit: true })).data;
    S.exp3 = e3.id;
    await fm.post(`/api/v1/expenses/${S.exp3}/transition`, { status: "APPROVED" });

    // Budget item of another project is refused; categories are managed by the finance manager only.
    await acc.expectError("POST", "/api/v1/expenses/categories", 403, { code: `sim_${RUN}`, name: "Sim" });
    const cat = (await fm.post("/api/v1/expenses/categories", { code: `sim_${RUN}`, name: `${TAG} catégorie` })).data;
    await fm.patch(`/api/v1/expenses/categories/${cat.id}`, { name: `${TAG} catégorie renommée` });
    await fm.del(`/api/v1/expenses/categories/${cat.id}`);
    // Budget-line picker of the expense form: only the lines of the project's APPROVED budget, for the accountant too
    // (who cannot read budgets otherwise). Our own project has no approved budget.
    expect((await acc.get(`/api/v1/expenses/budget-items?projectId=${S.project.id}`)).data).toEqual([]);
    const budgets = await sqlQuery<{ project_id: string; status: string; ids: string }>("select b.project_id, b.status, string_agg(i.id::text, ',' order by i.id) ids from public.event_budgets b join public.event_budget_items i on i.budget_id = b.id group by b.id, b.project_id, b.status");
    const approvedBudget = budgets.find((b) => b.status === "APPROVED");
    if (approvedBudget) {
      const picker = (await acc.get(`/api/v1/expenses/budget-items?projectId=${approvedBudget.project_id}`)).data as any[];
      expect(picker.map((x) => x.id).sort(), "picker = lines of the approved budget").toEqual(approvedBudget.ids.split(",").sort());
      expect(Object.keys(picker[0]).sort(), "no cost figure leaves with the picker").toEqual(["category", "description", "id"]);
    }
    const notApproved = budgets.find((b) => b.status !== "APPROVED");
    if (notApproved) {
      const refused = await acc.expectError("POST", "/api/v1/expenses", 422, { description: `${TAG} ligne d'un budget non approuvé`, amount: "1.000", eventProjectId: notApproved.project_id, budgetItemId: notApproved.ids.split(",")[0] });
      expect(refused.message).toMatch(/approved budget/i);
    }

    const list = await acc.get(`/api/v1/expenses?eventProjectId=${S.project.id}`);
    expect(list.total).toBe(1);
    expect(list.data[0].status).toBe("PAID");
    S.expNet = 168_067 + 10_000; S.expTax = 31_933 + 1_900; S.expPaid = 200_000;

    await acc.open("/finance/expenses");
    await acc.open(`/finance/expenses?eventProjectId=${S.project.id}`);
    await fm.open("/finance/expenses");
  });

  stage(6, "supplier bills: record, scan, approve, partial and full payment, cancelled payment, payables", async () => {
    await warm(acc, ROUTES.bills, ROUTES.payments, ROUTES.expenses.slice(-1));
    // The accountant records the bill against the supplier and the purchase order: 1 000.000 HT + 190.000 TVA.
    const otherSupplier = ((await acc.get("/api/v1/suppliers?pageSize=10")).data as any[]).find((s) => s.id !== S.supplier.id);
    // A purchase order of another supplier is refused (checked as finance manager, who can read purchase orders).
    if (otherSupplier) await fm.expectError("POST", "/api/v1/finance/bills", 422, { billNumber: `X-${RUN}`, supplierId: otherSupplier.id, purchaseOrderId: S.po.id, netTotal: "1.000" });
    // A previous, interrupted attempt of this stage may have left bills: cancel what can be, and use a fresh number.
    const leftovers = (await acc.get(`/api/v1/finance/bills?supplierId=${S.supplier.id}&pageSize=50`)).data as any[];
    for (const old of leftovers) {
      if (old.status === "CANCELLED") continue;
      for (const p of (await bill(acc, old.id)).payments ?? []) if (p.status === "CONFIRMED") await acc.post(`/api/v1/payments/${p.id}/cancel`, { reason: "tentative interrompue" });
      await acc.post(`/api/v1/finance/bills/${old.id}/cancel`, { reason: "tentative interrompue" });
    }
    const suffix = leftovers.length ? `-r${leftovers.length + 1}` : "";
    const billNo = `F-${RUN}${suffix}`;
    const billBody = { billNumber: billNo, supplierId: S.supplier.id, purchaseOrderId: S.po.id, billDate: todayTunis(), netTotal: "1000.000", taxTotal: "190.000", category: "subcontracting", description: `${TAG} sonorisation` };
    const asAccountant = await acc.raw("POST", "/api/v1/finance/bills", billBody);
    if (asAccountant.status === 404) {
      // SWITCH → finance_manager: the accountant cannot read purchase orders, so a bill linked to one is refused.
      note(`accountant: POST /api/v1/finance/bills with purchaseOrderId → 404 "${asAccountant.json?.error?.message}". The role holds procurement.bills.write but not procurement.orders.read, so it cannot record a bill against a purchase order (the "Record bill" button on a PO); the finance manager had to create it.`);
      S.bill = (await fm.post("/api/v1/finance/bills", billBody)).data.id;
    } else {
      expect(asAccountant.status, `create bill as accountant: ${asAccountant.text.slice(0, 300)}`).toBeLessThan(300);
      S.bill = asAccountant.json.data.id;
    }
    let b = await bill(acc, S.bill);
    expect(b.status).toBe("RECEIVED");
    expect(M(b.total), "total = net + VAT, computed by the database").toBe(1_190_000);
    expect(b.event_project_id, "project inherited from the purchase order").toBe(S.project.id);
    expect(b.due_date, "due date = bill date + supplier terms (45 days)").toBe(new Date(Date.parse(`${todayTunis()}T00:00:00Z`) + 45 * 86_400_000).toISOString().slice(0, 10));
    if (!b.purchase_order) note("Bill detail as accountant: the linked purchase order is not readable (role lacks procurement.orders.read), so the bill page shows no PO link/number for a bill the accountant created from that PO.");

    // Scan upload and retrieval.
    await acc.expectError("GET", `/api/v1/finance/bills/${S.bill}/document`, 404);
    await acc.upload(`/api/v1/finance/bills/${S.bill}/document`, { name: "facture fournisseur.pdf", mimeType: "application/pdf", buffer: SCAN_PDF });
    const doc = (await acc.get(`/api/v1/finance/bills/${S.bill}/document`)).data;
    const dl = await acc.context.request.get(doc.url);
    expect(dl.status()).toBe(200);
    expect((await dl.body()).equals(SCAN_PDF)).toBe(true);

    // Correct the amounts while RECEIVED, then approve. Paying before approval is refused.
    b = (await acc.patch(`/api/v1/finance/bills/${S.bill}`, { netTotal: "1000.000", taxTotal: "190.000" })).data;
    expect(M(b.total)).toBe(1_190_000);
    // A PATCH only changes what it sends: adding a note keeps the VAT amount.
    b = (await acc.patch(`/api/v1/finance/bills/${S.bill}`, { notes: TAG })).data;
    expect({ net: M(b.net_total), tax: M(b.tax_total), total: M(b.total) }, "a notes-only update keeps the amounts").toEqual({ net: 1_000_000, tax: 190_000, total: 1_190_000 });
    await acc.expectError("POST", `/api/v1/finance/bills/${S.bill}/payments`, 409, { amount: "100.000" });
    const costBefore = M((await acc.get(`/api/v1/events/projects/${S.project.id}/profitability`)).data.actualCost);
    const approved = (await acc.post(`/api/v1/finance/bills/${S.bill}/approve`, {})).data;
    expect(approved.status).toBe("APPROVED");
    note("Supplier bills: the accountant records, approves and pays a bill alone (one permission, procurement.bills.write, covers all three) — no second pair of eyes, unlike expenses where approval/payment needs finance.expenses.approve.");
    const prof = (await acc.get(`/api/v1/events/projects/${S.project.id}/profitability`)).data;
    expect(M(prof.actualCost) - costBefore, "approved bill (HT) booked as project cost").toBe(1_000_000);
    expect(M(prof.costBreakdown.SUPPLIER_BILL)).toBe(1_000_000);
    // Amounts frozen once approved.
    expect((await acc.expectError("PATCH", `/api/v1/finance/bills/${S.bill}`, 409, { netTotal: "900.000" })).code).toBe("DOCUMENT_IMMUTABLE");
    // …but the description, notes, due date and links of an approved bill stay editable (the "Edit" dialog of the bill page).
    b = (await acc.patch(`/api/v1/finance/bills/${S.bill}`, { description: `${TAG} sonorisation (validée)`, notes: `${TAG} validée` })).data;
    expect(b.description).toContain("validée");
    expect(M(b.total)).toBe(1_190_000);

    // Partial payment by cheque, then the remainder by transfer; over-payment refused.
    const bp1 = (await acc.post(`/api/v1/finance/bills/${S.bill}/payments`, { amount: "400.000", method: "CHEQUE", accountId: S.bank, reference: `${TAG}-BP1` }, { idempotencyKey: `${TAG}-bp1${suffix}` })).data;
    S.bp1 = bp1.id;
    expect(bp1.direction).toBe("OUTBOUND");
    b = await bill(acc, S.bill);
    expect(b.status).toBe("PARTIALLY_PAID");
    expect(M(b.paid_total)).toBe(400_000);
    expect((await pay(acc, S.bp1)).ledger[0].type).toBe("SUPPLIER_PAYMENT");
    expect(M((await pay(acc, S.bp1)).ledger[0].amount)).toBe(-400_000);
    await acc.expectError("POST", `/api/v1/finance/bills/${S.bill}/payments`, 409, { amount: "790.001" });
    expect(M((await bill(acc, S.bill)).paid_total), "refused over-payment leaves the bill untouched").toBe(400_000);
    let openItems = (await acc.get(`/api/v1/payments/open-items?supplierId=${S.supplier.id}`)).data;
    expect(openItems.bills.map((x: any) => x.id)).toEqual([S.bill]);
    const bp2 = (await acc.post(`/api/v1/finance/bills/${S.bill}/payments`, { amount: "790.000", method: "BANK_TRANSFER", reference: `${TAG}-BP2` })).data;
    S.bp2 = bp2.id;
    b = await bill(acc, S.bill);
    expect(b.status).toBe("PAID");
    expect(M(b.paid_total)).toBe(1_190_000);
    expect(b.payments).toHaveLength(2);
    // A paid bill cannot be cancelled or reopened.
    await acc.expectError("POST", `/api/v1/finance/bills/${S.bill}/cancel`, 409, { reason: "x" });
    await acc.expectError("POST", `/api/v1/finance/bills/${S.bill}/reopen`, 409, {});

    // Cancel the transfer (rejected by the bank): the bill reopens for the unpaid part.
    expect((await acc.post(`/api/v1/payments/${S.bp2}/cancel`, { reason: "Virement rejeté" })).data.status).toBe("CANCELLED");
    b = await bill(acc, S.bill);
    expect(b.status).toBe("PARTIALLY_PAID");
    expect(M(b.paid_total)).toBe(400_000);
    expect(b.supplier_payments).toHaveLength(1);
    expect((await pay(acc, S.bp2)).ledger).toHaveLength(0);
    // Payables: the open part (790.000) is in the aging report.
    const aging = (await acc.get("/api/v1/finance/reports/payables-aging")).data.rows as any[];
    expect(aging.reduce((s, r) => s + M(r.amount), 0)).toBeGreaterThanOrEqual(790_000);
    expect(M(aging.find((r) => r.bucket === "not_due").amount)).toBeGreaterThanOrEqual(790_000);
    // Paid again, through the payments dialog route this time (OUTBOUND payment allocated to the bill).
    const bp3 = (await acc.post("/api/v1/payments", { direction: "OUTBOUND", method: "BANK_TRANSFER", amount: "790.000", supplierId: S.supplier.id, eventProjectId: S.project.id, reference: `${TAG}-BP3`, allocations: [{ supplierBillId: S.bill, amount: "790.000" }] })).data;
    S.bp3 = bp3.id;
    b = await bill(acc, S.bill);
    expect(b.status).toBe("PAID");
    expect(M(b.paid_total)).toBe(1_190_000);
    expect((await acc.get(`/api/v1/payments/open-items?supplierId=${S.supplier.id}`)).data.bills).toHaveLength(0);

    // Second bill: approved, reopened, cancelled — the cost follows.
    const b2id = (await acc.post("/api/v1/finance/bills", { billNumber: `${billNo}-2`, supplierId: S.supplier.id, eventProjectId: S.project.id, netTotal: "50.000", taxTotal: "9.500", dueDate: todayTunis() })).data.id;
    S.bill2 = b2id;
    await acc.post(`/api/v1/finance/bills/${b2id}/approve`, {});
    expect(M((await acc.get(`/api/v1/events/projects/${S.project.id}/profitability`)).data.costBreakdown.SUPPLIER_BILL)).toBe(1_050_000);
    expect((await acc.post(`/api/v1/finance/bills/${b2id}/reopen`, { reason: "erreur de montant" })).data.status).toBe("RECEIVED");
    expect(M((await acc.get(`/api/v1/events/projects/${S.project.id}/profitability`)).data.costBreakdown.SUPPLIER_BILL)).toBe(1_000_000);
    expect((await acc.post(`/api/v1/finance/bills/${b2id}/cancel`, { reason: "doublon" })).data.status).toBe("CANCELLED");
    await acc.expectError("POST", `/api/v1/finance/bills/${b2id}/approve`, 409, {});
    // Duplicate bill number for the same supplier.
    const dup = await acc.raw("POST", "/api/v1/finance/bills", { billNumber: billNo, supplierId: S.supplier.id, netTotal: "1000.000", taxTotal: "190.000" });
    if (dup.status < 300) { note(`The same supplier bill number (${billNo}) can be recorded twice for one supplier (no duplicate check) → risk of paying a bill twice.`); await acc.post(`/api/v1/finance/bills/${dup.json.data.id}/cancel`, { reason: "doublon de test" }); }
    else expect(dup.status).toBe(409);

    const list = await acc.get(`/api/v1/finance/bills?supplierId=${S.supplier.id}&pageSize=50`);
    expect(list.data.find((x: any) => x.id === S.bill).status).toBe("PAID");
    expect((await acc.get(`/api/v1/finance/bills?supplierId=${S.supplier.id}&status=OPEN`)).total).toBe(0);
    expect(((await acc.get(`/api/v1/finance/bills?purchaseOrderId=${S.po.id}`)).data as any[]).filter((x) => x.status !== "CANCELLED")).toHaveLength(1);

    await acc.open("/finance/bills");
    await acc.open("/finance/bills/new");
    await acc.open(`/finance/bills/new?purchaseOrderId=${S.po.id}`);
    const prefilled = await acc.page.locator("body").innerText();
    if (!prefilled.includes(S.po.po_number ?? "BC-")) note(`/finance/bills/new?purchaseOrderId=… as accountant: no prefill from the purchase order (the role cannot read purchase orders), the "from PO" shortcut silently degrades to an empty form.`);
    await acc.open(`/finance/bills/${S.bill}`);
    await acc.open(`/finance/bills/${S.bill2}`);
    await acc.open(`/finance/payments/${S.bp1}`);
  });

  stage(7, "reports and overview: every figure against the books", async () => {
    await warm(acc, ROUTES.reports, ROUTES.invoices.slice(0, 5), ROUTES.bills.slice(0, 3), ROUTES.payments.slice(0, 1));
    const today = todayTunis();
    const daysAgo = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
    const from = daysAgo(120), monthStart = `${today.slice(0, 7)}-01`;
    const restA = S.invATotals.total - 200_000;

    // An overdue receivable and an overdue payable of ours, so the late aging buckets have known content.
    // Invoice E (59.500) is issued today like every invoice — the issue date cannot be chosen — and then aged 70 days
    // straight in the database (time passing), which puts it in the 61–90 days bucket.
    if (!S.E) { // left by an interrupted attempt of this stage?
      const left = ((await acc.get(`/api/v1/invoices?customerId=${S.customer.id}&pageSize=100`)).data as any[]).find((i) => i.status === "ISSUED" && M(i.total) === 59_500);
      if (left) S.E = { id: left.id, number: left.invoice_number, total: 59_500, net: 50_000, tax: 9_500, month: `${String(left.issue_date).slice(0, 7)}-01` };
    }
    if (!S.E) {
      const eId = (await acc.post("/api/v1/invoices", { source: "MANUAL", customerId: S.customer.id, division: "RENTAL", notes: `${TAG} facture E (échue)` })).data.id;
      await acc.post(`/api/v1/invoices/${eId}/items`, { description: "Location antérieure", quantity: 1, unitPrice: "50.000", taxRateId: S.rate.r19 });
      const eIssued = (await acc.post(`/api/v1/invoices/${eId}/issue`)).data;
      expect(eIssued.issue_date).toBe(today);
      S.E = { id: eId, number: eIssued.invoice_number, total: 59_500, net: 50_000, tax: 9_500, month: monthStart };
    }
    await sqlQuery("update public.invoices set due_date = current_date - 70 where id = $1", [S.E.id]);
    // Bill 3: approved, dated 70 days ago, due 40 days ago (bucket 31–60 days), 100.000 HT + 19.000 TVA, unpaid.
    if (!S.bill3) {
      const left = ((await acc.get(`/api/v1/finance/bills?supplierId=${S.supplier.id}&pageSize=50`)).data as any[]).find((x) => x.bill_number === `F-${RUN}-3`);
      if (left) { S.bill3 = left.id; S.bill3Month = `${String(left.bill_date).slice(0, 7)}-01`; }
    }
    if (!S.bill3) {
      S.bill3 = (await acc.post("/api/v1/finance/bills", { billNumber: `F-${RUN}-3`, supplierId: S.supplier.id, billDate: daysAgo(70), dueDate: daysAgo(40), netTotal: "100.000", taxTotal: "19.000" })).data.id;
      await acc.post(`/api/v1/finance/bills/${S.bill3}/approve`, {});
      S.bill3Month = `${daysAgo(70).slice(0, 7)}-01`;
    }
    saveState();
    expect((await acc.get(`/api/v1/invoices?customerId=${S.customer.id}&status=OVERDUE`)).data.map((i: any) => i.id)).toEqual([S.E.id]);
    expect((await acc.get(`/api/v1/finance/bills?supplierId=${S.supplier.id}&status=OVERDUE`)).data.map((b: any) => b.id)).toEqual([S.bill3]);

    /* Our own books, from the customer-filtered lists (exact). */
    const mine = (await acc.get(`/api/v1/invoices?customerId=${S.customer.id}&pageSize=100`)).data as any[];
    const issued = mine.filter((i) => ["ISSUED", "PARTIALLY_PAID", "PAID"].includes(i.status));
    const myNet = S.invATotals.net + 1_100_000 + 800_000 + 100_000 + 50_000; // A + B + C + D + E
    const myTax = S.invATotals.tax + 209_000 + 152_000 + 19_000 + 9_500;
    expect(issued.reduce((s, i) => s + M(i.net_total), 0), "net invoiced to our customer").toBe(myNet);
    expect(issued.reduce((s, i) => s + M(i.tax_total), 0)).toBe(myTax);
    const myOpen = issued.filter((i) => ["ISSUED", "PARTIALLY_PAID"].includes(i.status));
    expect(myOpen.map((i) => i.id).sort()).toEqual([S.B.id, S.E.id].sort());
    const myReceivable = 1_040_000 + 59_500;
    expect(myOpen.reduce((s, i) => s + M(i.balance_due), 0)).toBe(myReceivable);
    const myCashIn = S.inboundConfirmed + 50_000; // P1 + P3 + P4 + P5 (the cancelled cheque and the deposit are not revenue cash)
    const myPayments = (await acc.get(`/api/v1/payments?customerId=${S.customer.id}&direction=INBOUND&status=CONFIRMED&pageSize=100`)).data as any[];
    expect(myPayments.filter((p) => !p.rental_deposit_id).reduce((s, p) => s + M(p.amount), 0)).toBe(myCashIn);
    const myCosts = 168_067 + 10_000 + 1_000_000 + 100_000; // approved expenses (HT) + approved bills (HT)

    /** Rows of a query as integer millimes. */
    const books = async (text: string, params: (string | number)[] = []) => (await sqlQuery<Record<string, string>>(text, params)).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, /^-?\d+(\.\d+)?$/.test(String(v)) ? M(v) : v])) as Record<string, any>);
    /**
     * A report figure must equal the same figure recomputed from the tables (as the database owner, so without
     * row-level filtering). Other simulations write at the same time: the books are read before and after the
     * report and a mismatch is retried.
     */
    const sameAsBooks = async (label: string, read: () => Promise<Record<string, number>>, recompute: () => Promise<Record<string, number>>) => {
      let got: Record<string, number> = {}, after: Record<string, number> = {}, bad: string[] = [];
      for (let attempt = 0; attempt < 4; attempt++) {
        const before = await recompute(); got = await read(); after = await recompute();
        bad = Object.keys(got).filter((k) => got[k] !== (before[k] ?? 0) && got[k] !== (after[k] ?? 0));
        if (!bad.length) return got;
      }
      expect(Object.fromEntries(bad.map((k) => [k, got[k]])), `${label}: figures shown vs the books`).toEqual(Object.fromEntries(bad.map((k) => [k, after[k] ?? 0])));
      return got;
    };

    /* Overview KPIs. */
    const KPI_SQL = `select
      (select coalesce(sum(net_total),0) from public.invoices where status in ('ISSUED','PARTIALLY_PAID','PAID') and issue_date between $1::date and $2::date) as "invoicedRevenue",
      (select coalesce(sum(net_total),0) from public.invoices where status in ('ISSUED','PARTIALLY_PAID','PAID') and issue_date between $1::date and $2::date and division = 'RENTAL') as "rentalRevenue",
      (select coalesce(sum(net_total),0) from public.invoices where status in ('ISSUED','PARTIALLY_PAID','PAID') and issue_date between $1::date and $2::date and division = 'EVENT_PRODUCTION') as "eventRevenue",
      (select coalesce(sum(amount),0) from public.payments where direction = 'INBOUND' and status = 'CONFIRMED' and rental_deposit_id is null and (received_at at time zone 'Africa/Tunis')::date between $1::date and $2::date) as "cashCollected",
      (select coalesce(sum(amount),0) from public.expenses where status in ('APPROVED','PAID') and expense_date between $1::date and $2::date)
        + (select coalesce(sum(net_total),0) from public.supplier_bills where status in ('APPROVED','PARTIALLY_PAID','PAID') and bill_date between $1::date and $2::date)
        + (select coalesce(sum(cost),0) from public.staff_timesheets where status = 'APPROVED' and work_date between $1::date and $2::date) as "expenses",
      (select coalesce(sum(balance_due),0) from public.invoices where status in ('ISSUED','PARTIALLY_PAID')) as "outstandingReceivables",
      (select coalesce(sum(balance_due),0) from public.invoices where status in ('ISSUED','PARTIALLY_PAID') and due_date < current_date) as "overdueReceivables",
      (select coalesce(sum(total - paid_total),0) from public.supplier_bills where status in ('RECEIVED','APPROVED','PARTIALLY_PAID')) as "outstandingPayables"`;
    const kpiKeys = ["invoicedRevenue", "rentalRevenue", "eventRevenue", "cashCollected", "expenses", "outstandingReceivables", "overdueReceivables", "outstandingPayables"];
    const range = `from=${from}&to=${today}`;
    let overview: any;
    const readKpis = (a: Actor) => async () => { overview = (await a.get(`/api/v1/finance/overview?${range}`)).data; return Object.fromEntries(kpiKeys.map((k) => [k, M(overview.kpis[k])])); };
    const k = await sameAsBooks("overview KPIs as accountant", readKpis(acc), async () => (await books(KPI_SQL, [from, today]))[0] as Record<string, number>);
    expect(overview.range).toMatchObject({ from, to: today });
    expect(M(overview.kpis.grossProfit), "gross profit = invoiced revenue − costs").toBe(k.invoicedRevenue - k.expenses);
    expect(k.invoicedRevenue, "includes our invoices").toBeGreaterThanOrEqual(myNet);
    expect(k.rentalRevenue).toBeGreaterThanOrEqual(myNet - 800_000);
    expect(k.eventRevenue).toBeGreaterThanOrEqual(800_000);
    expect(k.cashCollected).toBeGreaterThanOrEqual(myCashIn);
    expect(k.expenses).toBeGreaterThanOrEqual(myCosts);
    expect(k.outstandingReceivables).toBeGreaterThanOrEqual(myReceivable);
    expect(k.overdueReceivables).toBeGreaterThanOrEqual(59_500);
    expect(k.outstandingPayables).toBeGreaterThanOrEqual(119_000);
    expect(overview.topOutstanding.length).toBeLessThanOrEqual(8);
    expect(overview.topOutstanding.every((i: any) => ["ISSUED", "PARTIALLY_PAID"].includes(i.status))).toBe(true);
    expect(overview.topOutstanding.map((i: any) => M(i.balance_due))).toEqual([...overview.topOutstanding.map((i: any) => M(i.balance_due))].sort((x: number, y: number) => y - x));
    expect(overview.recentPayments.length).toBeGreaterThan(0);
    expect(overview.cashFlow.length).toBeGreaterThan(0);
    expect(overview.receivablesAging).toHaveLength(5);
    expect(overview.payablesAging).toHaveLength(5);
    // The finance manager sees the same figures.
    await sameAsBooks("overview KPIs as finance manager", readKpis(fm), async () => (await books(KPI_SQL, [from, today]))[0] as Record<string, number>);
    // Division filter.
    const ev = (await acc.get(`/api/v1/finance/overview?${range}&division=EVENT_PRODUCTION`)).data.kpis;
    expect(M(ev.invoicedRevenue)).toBe(M(ev.eventRevenue));
    expect(M(ev.rentalRevenue)).toBe(0);
    // Analytics wrappers used by the dashboard are open to the accountant too.
    expect(M((await acc.get(`/api/v1/analytics/kpis?${range}`)).data.outstandingReceivables)).toBeGreaterThanOrEqual(myReceivable);
    note(`Revenue figures ignore credit notes: our customer was invoiced ${D(myNet)} HT and credited 1000.000 HT (three avoirs), yet "invoiced revenue", the revenue report and project profitability still count the full ${D(myNet)}. Only the VAT summary subtracts credit notes.`);

    /* Revenue by month. */
    const REV_SQL = `select count(*) as invoices, coalesce(sum(net_total),0) net, coalesce(sum(tax_total),0) tax, coalesce(sum(total),0) total,
      coalesce(sum(net_total) filter (where division = 'RENTAL'),0) rental, coalesce(sum(net_total) filter (where division = 'EVENT_PRODUCTION'),0) events
      from public.invoices where status in ('ISSUED','PARTIALLY_PAID','PAID') and issue_date between $1::date and $2::date`;
    const rev = await sameAsBooks("revenue report, current month", async () => {
      const row = ((await acc.get(`/api/v1/finance/reports/revenue?${range}`)).data.rows as any[]).find((r) => r.month === monthStart);
      return { invoices: M(row.invoices), net: M(row.net), tax: M(row.tax), total: M(row.total), rental: M(row.rental), events: M(row.events) };
    }, async () => (await books(REV_SQL, [monthStart, today]))[0] as Record<string, number>);
    expect(rev.net).toBeGreaterThanOrEqual(myNet);
    expect(rev.total).toBe(rev.net + rev.tax);

    /* Cash flow (ledger). */
    const CF_SQL = `select coalesce(sum(amount) filter (where amount > 0),0) inflows, coalesce(-sum(amount) filter (where amount < 0),0) outflows, coalesce(sum(amount),0) net
      from public.financial_transactions where (occurred_at at time zone 'Africa/Tunis')::date between $1::date and $2::date`;
    const cf = await sameAsBooks("cash-flow report, current month", async () => {
      const row = ((await acc.get(`/api/v1/finance/reports/cash-flow?from=${monthStart}&to=${today}&granularity=month`)).data.rows as any[]).find((r) => r.period === monthStart);
      return { inflows: M(row?.inflows), outflows: M(row?.outflows), net: M(row?.net) };
    }, async () => (await books(CF_SQL, [monthStart, today]))[0] as Record<string, number>);
    expect(cf.net).toBe(cf.inflows - cf.outflows);
    // Our own ledger, per account: cash +200 +50 +500 (deposit) −200 (expense); bank +150 +rest of A −380 (refund) −400 −790 (bill).
    const ids = [S.p1, S.p2, S.p3, S.p4, S.p5, S.depPay, S.depRefund, S.bp1, S.bp2, S.bp3, S.exp1].join(",");
    const ledger = await books("select account_id, sum(amount) v, count(*) n from public.financial_transactions where reference_id = any(string_to_array($1, ',')::uuid[]) group by 1", [ids]);
    const myIn = 200_000 + 50_000 + 500_000 + 150_000 + restA, myOut = 200_000 + 380_000 + 400_000 + 790_000;
    expect(ledger.find((l) => l.account_id === S.cash)?.v, "cash box movements of this simulation").toBe(550_000);
    expect(ledger.find((l) => l.account_id === S.bank)?.v, "bank movements of this simulation").toBe(150_000 + restA - 1_570_000);
    expect(ledger.reduce((s, l) => s + l.n, 0), "one ledger line per confirmed payment / paid expense, none for the two cancelled payments").toBe(M(9));
    expect(cf.inflows).toBeGreaterThanOrEqual(myIn);
    expect(cf.outflows).toBeGreaterThanOrEqual(myOut);
    const day = ((await acc.get(`/api/v1/finance/reports/cash-flow?from=${today}&to=${today}&granularity=day`)).data.rows as any[]).find((r) => r.period === today);
    expect(M(day?.inflows)).toBeGreaterThanOrEqual(myIn);

    /* Receivables and payables aging. */
    const BUCKETS = ["not_due", "1_30", "31_60", "61_90", "90_plus"];
    const flatAging = (rows: any[], countKey: string) => Object.fromEntries(BUCKETS.flatMap((b) => { const r = rows.find((x) => x.bucket === b); return [[`${b}.amount`, M(r?.amount ?? r?.v)], [`${b}.count`, Number(r?.[countKey] ?? r?.n ?? 0)]]; }));
    const agingSql = (table: string, amount: string, statuses: string, nullDue: string) => `select bucket, count(*)::int n, coalesce(sum(amt),0)::text v from (
      select case when ${nullDue} due_date >= current_date then 'not_due' when current_date - due_date <= 30 then '1_30' when current_date - due_date <= 60 then '31_60' when current_date - due_date <= 90 then '61_90' else '90_plus' end bucket, ${amount} amt
      from public.${table} where status in (${statuses})) x group by 1`;
    const rawRows = async (text: string) => sqlQuery<Record<string, any>>(text);
    const recv = await sameAsBooks("receivables aging", async () => flatAging((await acc.get("/api/v1/finance/reports/receivables-aging")).data.rows, "invoice_count"),
      async () => flatAging(await rawRows(agingSql("invoices", "balance_due", "'ISSUED','PARTIALLY_PAID'", "")), "n"));
    expect(recv["not_due.amount"], "invoice B (1 040.000) is not due yet").toBeGreaterThanOrEqual(1_040_000);
    expect(recv["61_90.amount"], "invoice E (59.500) is 70 days late").toBeGreaterThanOrEqual(59_500);
    expect(BUCKETS.reduce((s, b) => s + recv[`${b}.amount`], 0), "aging total = outstanding receivables").toBeGreaterThanOrEqual(myReceivable);
    const payb = await sameAsBooks("payables aging", async () => flatAging((await acc.get("/api/v1/finance/reports/payables-aging")).data.rows, "bill_count"),
      async () => flatAging(await rawRows(agingSql("supplier_bills", "total - paid_total", "'RECEIVED','APPROVED','PARTIALLY_PAID'", "due_date is null or")), "n"));
    expect(payb["31_60.amount"], "bill 3 (119.000) is 40 days late").toBeGreaterThanOrEqual(119_000);
    expect((await acc.get("/api/v1/analytics/receivables-aging")).data).toHaveLength(5);

    /* VAT summary, month by month. */
    const VAT_SQL = `with m as (select generate_series(date_trunc('month', $1::date), date_trunc('month', $2::date), interval '1 month')::date as m)
      select to_char(m.m, 'YYYY-MM-DD') period,
        (select coalesce(sum(tax_total),0) from public.invoices where status in ('ISSUED','PARTIALLY_PAID','PAID') and issue_date between $1::date and $2::date and date_trunc('month', issue_date)::date = m.m) collected,
        (select coalesce(sum(tax_total),0) from public.credit_notes where status in ('ISSUED','APPLIED') and issue_date between $1::date and $2::date and date_trunc('month', issue_date)::date = m.m) credited,
        (select coalesce(sum(tax_total),0) from public.supplier_bills where status in ('APPROVED','PARTIALLY_PAID','PAID') and bill_date between $1::date and $2::date and date_trunc('month', bill_date)::date = m.m) deductible_bills,
        (select coalesce(sum(tax_amount),0) from public.expenses where status in ('APPROVED','PAID') and expense_date between $1::date and $2::date and date_trunc('month', expense_date)::date = m.m) deductible_expenses
      from m order by 1`;
    const VAT_COLS = ["collected", "credited", "deductible_bills", "deductible_expenses"];
    const flatVat = (rows: any[]) => Object.fromEntries(rows.flatMap((r) => VAT_COLS.map((c) => [`${r.period}.${c}`, M(r[c])])));
    let vatRows: any[] = [];
    const vat = await sameAsBooks("VAT summary", async () => { vatRows = (await acc.get(`/api/v1/finance/reports/vat?${range}`)).data.rows; return flatVat(vatRows); },
      async () => flatVat(await sqlQuery<Record<string, any>>(VAT_SQL, [from, today])));
    for (const r of vatRows) expect(M(r.net_payable), `net VAT of ${r.period}`).toBe(M(r.collected) - M(r.credited) - M(r.deductible_bills) - M(r.deductible_expenses));
    expect(vat[`${monthStart}.collected`]).toBeGreaterThanOrEqual(myTax);
    expect(vat[`${monthStart}.credited`], "three credit notes: 19.000 + 152.000 + 19.000").toBeGreaterThanOrEqual(190_000);
    expect(vat[`${monthStart}.deductible_bills`]).toBeGreaterThanOrEqual(190_000);
    expect(vat[`${monthStart}.deductible_expenses`]).toBeGreaterThanOrEqual(31_933 + 1_900);
    expect(vat[`${S.E.month}.collected`]).toBeGreaterThanOrEqual(9_500);
    expect(vat[`${S.bill3Month}.deductible_bills`]).toBeGreaterThanOrEqual(19_000);

    /* Profitability, filtered on our customer: exactly our project and our rental order. */
    const projects = (await acc.get(`/api/v1/finance/profitability?type=projects&customerId=${S.customer.id}`)).data;
    expect(projects.type).toBe("projects");
    expect(projects.rows).toHaveLength(1);
    const pr = projects.rows[0];
    expect(pr.projectId).toBe(S.project.id);
    expect(M(pr.actualCost), "expense 168.067 + bill 1 000.000 (HT)").toBe(1_168_067);
    expect({ EXPENSE: M(pr.costBreakdown.EXPENSE), SUPPLIER_BILL: M(pr.costBreakdown.SUPPLIER_BILL) }).toEqual({ EXPENSE: 168_067, SUPPLIER_BILL: 1_000_000 });
    expect(M(pr.invoicedNet), "invoice C (800.000 HT) is linked to the project").toBe(800_000);
    expect(M(pr.collected)).toBe(0);
    expect(M(pr.outstanding)).toBe(0);
    expect(M(pr.contractValue)).toBe(0);
    expect(M(pr.actualProfit)).toBe(-1_168_067);
    const orders = (await acc.get(`/api/v1/finance/profitability?type=orders&customerId=${S.customer.id}`)).data;
    expect(orders.rows).toHaveLength(1);
    expect(orders.rows[0].orderId).toBe(S.order.id);
    expect(M(orders.rows[0].orderNet)).toBe(M(S.order.net_total));
    expect(M(orders.rows[0].invoicedNet)).toBe(0);
    expect(M(orders.rows[0].directCost)).toBe(0);

    /* CSV exports and input validation. */
    for (const [url, header] of [
      [`/api/v1/finance/profitability?type=projects&customerId=${S.customer.id}&format=csv`, "Project,Title,Customer"],
      [`/api/v1/finance/profitability?type=orders&customerId=${S.customer.id}&format=csv`, "Order,Customer,Status"],
      [`/api/v1/finance/reports/revenue?${range}&format=csv`, "Month,Invoices"],
      [`/api/v1/finance/reports/cash-flow?${range}&format=csv`, "Period,Inflows,Outflows,Net"],
      [`/api/v1/finance/reports/receivables-aging?format=csv`, "Bucket,Invoices,Balance due"],
      [`/api/v1/finance/reports/payables-aging?format=csv`, "Bucket,Bills,Amount due"],
      [`/api/v1/finance/reports/vat?${range}&format=csv`, "Month,VAT collected"],
    ] as const) {
      const r = await acc.raw("GET", url);
      expect(r.status, `CSV ${url}`).toBe(200);
      expect(r.text.replace(/^﻿/, "").split(/\r?\n/)[0], `CSV header of ${url}`).toContain(header);
    }
    expect((await acc.raw("GET", `/api/v1/finance/profitability?type=projects&customerId=${S.customer.id}&format=csv`)).text).toContain(pr.projectNumber);
    await acc.expectError("GET", `/api/v1/finance/reports/revenue?from=${today}&to=${from}`, 422);
    await acc.expectError("GET", "/api/v1/finance/reports/unknown", 422);
    // Equipment utilization: the finance roles get the same report as the administrator (the aggregate only —
    // they still cannot read the equipment catalog), and the overview KPI follows.
    const utilAdmin = (await admin.get(`/api/v1/finance/reports/utilization?${range}`)).data.rows as any[];
    expect(utilAdmin.length, "the administrator gets utilization rows").toBeGreaterThan(0);
    for (const a of [acc, fm]) {
      const rows = (await a.get(`/api/v1/finance/reports/utilization?${range}`)).data.rows as any[];
      expect(rows.map((r) => r.equipment_id).sort(), `${a.role}: utilization report`).toEqual(utilAdmin.map((r) => r.equipment_id).sort());
      await a.expectError("GET", "/api/v1/equipment?pageSize=1", 403);
    }
    const utilCsv = await acc.raw("GET", `/api/v1/finance/reports/utilization?${range}&format=csv`);
    expect(utilCsv.text.replace(/^\uFEFF/, "").split(/\r?\n/)[0]).toContain("Equipment ID,SKU");
    expect(utilCsv.text.split(/\r?\n/).filter(Boolean).length).toBe(utilAdmin.length + 1);
    const kpiAdmin = (await admin.get(`/api/v1/finance/overview?${range}`)).data.kpis.equipmentUtilizationPercent;
    expect((await acc.get(`/api/v1/finance/overview?${range}`)).data.kpis.equipmentUtilizationPercent, "utilization KPI as accountant = as administrator").toBe(kpiAdmin);

    await acc.open("/finance");
    await acc.open(`/finance?from=${from}&to=${today}`);
    await acc.open("/finance?division=RENTAL");
    await acc.open("/finance/profitability");
    await acc.open(`/finance/profitability?type=orders&customerId=${S.customer.id}`);
    await acc.open("/finance/reports");
    await acc.open(`/finance/reports?from=${from}&to=${today}`);
    await fm.open("/finance/reports/settings");
  });

  stage(8, "consistency: numbering, balances, statuses, ledger, audit trail", async () => {
    await warm(fm, ROUTES.invoices.slice(0, 6), ["/audit", "/users/me"]);
    const q = <T extends Record<string, unknown>>(text: string, params: (string | number)[] = []) => sqlQuery<T>(text, params);

    // Document numbers: no gap and no duplicate in the whole sequence of the year (other simulations issue too).
    const contiguous = (numbers: string[]) => {
      const byPrefix = new Map<string, number[]>();
      for (const n of numbers) { const m = /^(.*)-(\d+)$/.exec(n)!; byPrefix.set(m[1]!, [...(byPrefix.get(m[1]!) ?? []), Number(m[2])]); }
      const gaps: string[] = [];
      for (const [prefix, seqs] of byPrefix) {
        seqs.sort((a, b) => a - b);
        seqs.forEach((v, i) => { if (v !== i + 1) gaps.push(`${prefix}: position ${i + 1} holds ${v}`); });
      }
      return gaps.slice(0, 5);
    };
    const invNumbers = (await q<{ n: string }>("select invoice_number n from public.invoices where invoice_number is not null")).map((r) => r.n);
    expect(new Set(invNumbers).size).toBe(invNumbers.length);
    expect(contiguous(invNumbers), "invoice numbers are gap-free").toEqual([]);
    const cnNumbers = (await q<{ n: string }>("select credit_note_number n from public.credit_notes where credit_note_number is not null")).map((r) => r.n);
    expect(contiguous(cnNumbers), "credit note numbers are gap-free").toEqual([]);
    const payGaps = contiguous((await q<{ n: string }>("select payment_number n from public.payments")).map((r) => r.n));
    if (payGaps.length) note(`Payment numbers have gaps (${payGaps.join("; ")}).`);
    // Our own invoices are numbered in the order they were issued; drafts and deleted drafts never took a number.
    const mine = await q<{ id: string; invoice_number: string | null; status: string; total: string; paid_total: string; credited_total: string; balance_due: string; issued_at: string | null }>(
      "select id, invoice_number, status, total, paid_total, credited_total, balance_due, issued_at from public.invoices where customer_id = $1 order by issued_at nulls last", [S.customer.id]);
    expect(mine.map((i) => i.id)).toEqual([S.invA, S.B.id, S.C.id, S.Dinv.id, S.E.id]);
    const seq = mine.map((i) => Number(/(\d+)$/.exec(i.invoice_number!)![1]));
    expect(seq, "our numbers increase with the issue order").toEqual([...seq].sort((a, b) => a - b));
    expect(mine.map((i) => i.status)).toEqual(["PAID", "PARTIALLY_PAID", "PAID", "PAID", "ISSUED"]);
    for (const i of mine) expect(M(i.balance_due), `balance of ${i.invoice_number}`).toBe(M(i.total) - M(i.paid_total) - M(i.credited_total));
    const negative = mine.filter((i) => M(i.balance_due) < 0).map((i) => i.id);
    expect(negative, "no negative balance except the invoice credited after a payment (reported)").toEqual(S.dBalance < 0 ? [S.Dinv.id] : []);

    // Whole books: totals carried on documents equal what their rows add up to.
    const zero = async (label: string, text: string) => expect((await q<{ n: string }>(`select count(*) n from (${text}) x`))[0]!.n, label).toBe("0");
    await zero("invoice paid_total = confirmed allocations", `select i.id from public.invoices i where abs(i.paid_total - coalesce((select sum(a.amount) from public.payment_allocations a join public.payments p on p.id = a.payment_id where a.invoice_id = i.id and p.status = 'CONFIRMED'), 0)) > 0.0005`);
    await zero("invoice credited_total = applied credit notes", `select i.id from public.invoices i where abs(i.credited_total - coalesce((select sum(c.total) from public.credit_notes c where c.invoice_id = i.id and c.status in ('ISSUED','APPLIED')), 0)) > 0.0005`);
    await zero("invoice totals = lines", `select i.id from public.invoices i where abs(i.total - coalesce((select sum(l.total) from public.invoice_items l where l.invoice_id = i.id), 0)) > 0.0005 or abs(i.total - i.net_total - i.tax_total) > 0.0005`);
    await zero("invoice status matches the amounts", `select i.id from public.invoices i where
      (i.status = 'DRAFT' and (i.invoice_number is not null or i.paid_total <> 0))
      or (i.status in ('ISSUED','PARTIALLY_PAID','PAID') and i.invoice_number is null)
      or (i.status = 'ISSUED' and i.paid_total <> 0)
      or (i.status = 'PARTIALLY_PAID' and (i.paid_total = 0 or i.paid_total + i.credited_total >= i.total))
      or (i.status = 'PAID' and i.paid_total + i.credited_total < i.total)`);
    await zero("payment allocated_total = allocations ≤ amount", `select p.id from public.payments p where abs(p.allocated_total - coalesce((select sum(a.amount) from public.payment_allocations a where a.payment_id = p.id), 0)) > 0.0005 or p.allocated_total > p.amount`);
    await zero("cancelled payments hold no allocation", `select a.id from public.payment_allocations a join public.payments p on p.id = a.payment_id where p.status <> 'CONFIRMED'`);
    await zero("one ledger line per confirmed payment, signed", `select p.id from public.payments p where p.status = 'CONFIRMED' and (select count(*) from public.financial_transactions t where t.reference_type = 'PAYMENT' and t.reference_id = p.id and t.amount = case when p.direction = 'INBOUND' then p.amount else -p.amount end and t.account_id is not distinct from p.account_id) <> 1`);
    await zero("no ledger line for a payment that is not confirmed", `select t.id from public.financial_transactions t left join public.payments p on p.id = t.reference_id where t.reference_type = 'PAYMENT' and (p.id is null or p.status <> 'CONFIRMED')`);
    await zero("supplier bill paid_total = its payments, status in line", `select b.id from public.supplier_bills b where abs(b.paid_total - coalesce((select sum(s.amount) from public.supplier_payments s where s.bill_id = b.id), 0)) > 0.0005
      or (b.status = 'PAID' and b.paid_total < b.total) or (b.status = 'PARTIALLY_PAID' and (b.paid_total = 0 or b.paid_total >= b.total)) or (b.status in ('DRAFT','RECEIVED','APPROVED','CANCELLED') and b.paid_total <> 0)
      or abs(b.total - b.net_total - b.tax_total) > 0.0005`);
    await zero("settled deposits: retained + refunded = amount", `select d.id from public.rental_deposits d where d.status in ('REFUNDED','RETAINED','PARTIALLY_RETAINED') and abs(d.retained_amount + d.refunded_amount - d.amount) > 0.0005`);
    await zero("held deposits have their receipt for the full amount", `select d.id from public.rental_deposits d left join public.payments p on p.id = d.payment_id where d.status = 'HELD' and (p.id is null or p.status <> 'CONFIRMED' or p.amount <> d.amount)`);
    await zero("project actual cost = its cost allocations", `select p.id from public.event_projects p where abs(p.actual_cost - coalesce((select sum(c.amount) from public.project_cost_allocations c where c.event_project_id = p.id), 0)) > 0.0005`);
    await zero("paid expenses are in the ledger once", `select e.id from public.expenses e where e.status = 'PAID' and (select count(*) from public.financial_transactions t where t.reference_type = 'EXPENSE' and t.reference_id = e.id and t.amount = -e.total) <> 1`);

    // Cancellation is the finance manager's: an invoice with payments cannot be cancelled, an unpaid one keeps its number.
    await acc.expectError("POST", `/api/v1/invoices/${S.E.id}/cancel`, 403, { reason: "créance irrécouvrable" });
    await fm.expectError("POST", `/api/v1/invoices/${S.invA}/cancel`, 409, { reason: "erreur" });
    await fm.expectError("POST", `/api/v1/invoices/${S.E.id}/cancel`, 422, {});
    const cancelled = (await fm.post(`/api/v1/invoices/${S.E.id}/cancel`, { reason: "Créance irrécouvrable (simulation)" })).data;
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.invoice_number, "a cancelled invoice keeps its number").toBe(S.E.number);
    await acc.expectError("POST", "/api/v1/payments", 409, { direction: "INBOUND", method: "CASH", amount: "1.000", customerId: S.customer.id, allocations: [{ invoiceId: S.E.id, amount: "1.000" }] });
    expect((await acc.get(`/api/v1/invoices?customerId=${S.customer.id}&status=OPEN`)).data.map((i: any) => i.id)).toEqual([S.B.id]);
    await acc.open(`/finance/invoices/${S.E.id}`);

    // Audit trail (finance manager; the accountant has no access to it): who issued invoice A.
    await acc.expectError("GET", `/api/v1/audit?table=invoices&rowId=${S.invA}`, 403);
    const me = (await acc.get("/api/v1/users/me")).data;
    const audit = await fm.get(`/api/v1/audit?table=invoices&rowId=${S.invA}&pageSize=100`);
    expect(audit.total, "audit rows for invoice A").toBeGreaterThan(1);
    expect(JSON.stringify(audit.data), "the audit trail names the accountant").toContain(me.userId);
  });

  stage(9, "access matrix: sidebar and pages, accountant and finance manager", async () => {
    const matrix = (S.matrix ??= {});
    matrix.pages = {};
    matrix.permissions = {};
    const broken: string[] = [];
    const visit = async (a: Actor, href: string) => {
      try { await a.open(href); return new URL(a.page.url()).pathname.startsWith("/no-access") ? "refused (no-access page)" : "ok"; }
      catch (e) {
        const m = String((e as Error).message);
        if (/HTTP 404|could not be found/i.test(m)) return "404";
        if (/error screen|HTTP 5\d\d|HTTP 403/i.test(m)) return "refused (error screen)";
        if (/login/i.test(m)) return "login";
        return `failed: ${m.slice(0, 120)}`;
      }
    };
    // Pages reached from buttons rather than from the sidebar.
    const extras = [
      { label: "New invoice", href: "/finance/invoices/new", permissions: ["finance.invoices.write"] },
      { label: "Record supplier bill", href: "/finance/bills/new", permissions: ["procurement.bills.write"] },
      { label: "Finance settings (accounts, tax rates)", href: "/finance/reports/settings", permissions: ["finance.accounts.write"] },
      { label: "My profile", href: "/system/profile", permissions: [] as string[] },
    ];
    for (const [role, a] of [["accountant", acc], ["finance_manager", fm]] as const) {
      const me = (await a.get("/api/v1/users/me")).data;
      expect(me.roles.map((r: any) => r.code)).toEqual([role]);
      matrix.permissions[role] = [...me.permissions].sort();
      await a.open("/");
      const shown = new Set((await a.page.locator('nav[aria-label="Main"] a').evaluateAll((els) => els.map((e) => e.getAttribute("href")))).filter(Boolean) as string[]);
      const expected = NAVIGATION.flatMap((g) => g.items).filter((i) => allowedBy(me.permissions, i.permissions)).map((i) => i.href);
      expect([...shown].sort(), `${role}: the sidebar shows exactly the links its permissions reveal`).toEqual([...expected].sort());
      for (const g of NAVIGATION) for (const item of g.items) {
        const visible = shown.has(item.href);
        const page = await visit(a, item.href);
        (matrix.pages[item.href] ??= { group: g.label, label: item.label, requires: item.permissions })[role] = { visible, page };
        if (visible && page !== "ok") broken.push(`${role}: "${g.label} › ${item.label}" (${item.href}) is in the sidebar but the page answers: ${page}`);
        if (!visible && page === "ok") note(`${role}: ${item.href} ("${item.label}") is hidden from the sidebar but opens when the URL is typed.`);
      }
      for (const x of extras) {
        const should = allowedBy(me.permissions, x.permissions);
        const page = await visit(a, x.href);
        (matrix.pages[x.href] ??= { group: "(buttons)", label: x.label, requires: x.permissions })[role] = { visible: should, page };
        if (should !== (page === "ok")) broken.push(`${role}: ${x.href} ("${x.label}") should be ${should ? "allowed" : "refused"} but answers: ${page}`);
      }
    }
    matrix.brokenLinks = broken;
    console.log(`[matrix] sidebar / pages (visible → page result)\n${Object.entries(matrix.pages as Record<string, any>).map(([href, r]) => `  ${`${r.group} › ${r.label}`.padEnd(46)} ${href.padEnd(28)} accountant: ${r.accountant.visible ? "shown " : "hidden"} → ${String(r.accountant.page).padEnd(22)} finance_manager: ${r.finance_manager.visible ? "shown " : "hidden"} → ${r.finance_manager.page}`).join("\n")}`);
    for (const b of broken) console.log(`[defect] ${b}`);
    expect(broken, "sidebar links that lead to an error, or pages whose access differs from the role's permissions").toEqual([]);
  });

  stage(10, "access matrix: API actions, accountant and finance manager", async () => {
    const matrix = (S.matrix ??= {});
    const Z = NIL;
    const spec = await acc.get("/api/v1/openapi.json");
    const declared = (method: string, template: string): string[] | undefined => spec.paths?.[template]?.[method.toLowerCase()]?.["x-permissions"];
    const fill = (template: string) => template.replace("{type}", "employee").replace("{report}", "revenue").replace("{key}", "numbering.invoice").replace("{code}", "x").replace(/\{[a-zA-Z]+\}/g, Z);
    const perms: Record<string, string[]> = {};
    for (const [role, a] of [["accountant", acc], ["finance_manager", fm]] as const) perms[role] = (await a.get("/api/v1/users/me")).data.permissions;

    /**
     * [area, action, method, OpenAPI path template, query string]. Write probes carry an empty body and unknown
     * ids: when the role passes the permission gate the answer is 404/422 (nothing is changed), otherwise 403.
     */
    const P: [string, string, string, string, string?][] = [
      ["Invoices", "list", "GET", "/api/v1/invoices"], ["Invoices", "read one", "GET", "/api/v1/invoices/{id}"], ["Invoices", "create draft", "POST", "/api/v1/invoices"],
      ["Invoices", "edit draft", "PATCH", "/api/v1/invoices/{id}"], ["Invoices", "delete draft", "DELETE", "/api/v1/invoices/{id}"], ["Invoices", "add line", "POST", "/api/v1/invoices/{id}/items"],
      ["Invoices", "edit line", "PATCH", "/api/v1/invoices/{id}/items/{itemId}"], ["Invoices", "delete line", "DELETE", "/api/v1/invoices/{id}/items/{itemId}"],
      ["Invoices", "issue", "POST", "/api/v1/invoices/{id}/issue"], ["Invoices", "cancel", "POST", "/api/v1/invoices/{id}/cancel"], ["Invoices", "send by e-mail", "POST", "/api/v1/invoices/{id}/send"],
      ["Invoices", "PDF", "GET", "/api/v1/invoices/{id}/pdf"], ["Invoices", "from rental order", "POST", "/api/v1/rental-orders/{id}/invoices"], ["Invoices", "from event project", "POST", "/api/v1/events/projects/{id}/invoices"],
      ["Credit notes", "create", "POST", "/api/v1/invoices/{id}/credit-notes"], ["Credit notes", "list", "GET", "/api/v1/credit-notes"], ["Credit notes", "read one", "GET", "/api/v1/credit-notes/{id}"],
      ["Credit notes", "edit line", "PATCH", "/api/v1/credit-notes/{id}/items/{itemId}"], ["Credit notes", "issue", "POST", "/api/v1/credit-notes/{id}/issue"], ["Credit notes", "delete draft", "DELETE", "/api/v1/credit-notes/{id}"],
      ["Credit notes", "PDF", "GET", "/api/v1/credit-notes/{id}/pdf"],
      ["Payments", "list", "GET", "/api/v1/payments"], ["Payments", "read one", "GET", "/api/v1/payments/{id}"], ["Payments", "record", "POST", "/api/v1/payments"],
      ["Payments", "allocate", "POST", "/api/v1/payments/{id}/allocate"], ["Payments", "cancel", "POST", "/api/v1/payments/{id}/cancel"], ["Payments", "open items", "GET", "/api/v1/payments/open-items"],
      ["Payments", "refund customer credit", "POST", "/api/v1/payments/{id}/refund"], ["Payments", "customer credit balance", "GET", "/api/v1/finance/customer-credits", `customerId=${Z}`],
      ["Deposits", "list", "GET", "/api/v1/finance/deposits"], ["Deposits", "settle", "POST", "/api/v1/finance/deposits/{id}/settle"], ["Deposits", "receive (rental order route)", "POST", "/api/v1/rental-orders/{id}/deposit/payment"],
      ["Deposits", "settle (rental order route)", "POST", "/api/v1/rental-orders/{id}/deposit/settle"],
      ["Expenses", "list", "GET", "/api/v1/expenses"], ["Expenses", "read one", "GET", "/api/v1/expenses/{id}"], ["Expenses", "create", "POST", "/api/v1/expenses"], ["Expenses", "edit", "PATCH", "/api/v1/expenses/{id}"],
      ["Expenses", "delete", "DELETE", "/api/v1/expenses/{id}"], ["Expenses", "transition (route gate)", "POST", "/api/v1/expenses/{id}/transition"], ["Expenses", "view receipt", "GET", "/api/v1/expenses/{id}/receipt"],
      ["Expenses", "categories list", "GET", "/api/v1/expenses/categories"], ["Expenses", "category create", "POST", "/api/v1/expenses/categories"], ["Expenses", "category edit", "PATCH", "/api/v1/expenses/categories/{id}"],
      ["Expenses", "category delete", "DELETE", "/api/v1/expenses/categories/{id}"], ["Expenses", "budget items picker", "GET", "/api/v1/expenses/budget-items", `projectId=${Z}`],
      ["Supplier bills", "list", "GET", "/api/v1/finance/bills"], ["Supplier bills", "read one", "GET", "/api/v1/finance/bills/{id}"], ["Supplier bills", "create", "POST", "/api/v1/finance/bills"],
      ["Supplier bills", "edit", "PATCH", "/api/v1/finance/bills/{id}"], ["Supplier bills", "approve", "POST", "/api/v1/finance/bills/{id}/approve"], ["Supplier bills", "reopen", "POST", "/api/v1/finance/bills/{id}/reopen"],
      ["Supplier bills", "cancel", "POST", "/api/v1/finance/bills/{id}/cancel"], ["Supplier bills", "pay", "POST", "/api/v1/finance/bills/{id}/payments"], ["Supplier bills", "view scan", "GET", "/api/v1/finance/bills/{id}/document"],
      ["Reports", "overview", "GET", "/api/v1/finance/overview"], ["Reports", "profitability", "GET", "/api/v1/finance/profitability"], ["Reports", "revenue / cash flow / aging / VAT", "GET", "/api/v1/finance/reports/{report}"],
      ["Reports", "dashboard KPIs", "GET", "/api/v1/analytics/kpis"], ["Reports", "dashboard cash flow", "GET", "/api/v1/analytics/cash-flow"], ["Reports", "dashboard receivables aging", "GET", "/api/v1/analytics/receivables-aging"],
      ["Reports", "equipment utilization", "GET", "/api/v1/analytics/utilization"],
      ["Finance settings", "accounts list", "GET", "/api/v1/finance/accounts"], ["Finance settings", "account create", "POST", "/api/v1/finance/accounts"], ["Finance settings", "account edit", "PATCH", "/api/v1/finance/accounts/{id}"],
      ["Finance settings", "account delete", "DELETE", "/api/v1/finance/accounts/{id}"], ["Finance settings", "tax rates list", "GET", "/api/v1/finance/tax-rates"], ["Finance settings", "tax rate create", "POST", "/api/v1/finance/tax-rates"],
      ["Finance settings", "tax rate edit", "PATCH", "/api/v1/finance/tax-rates/{id}"], ["Finance settings", "tax rate delete", "DELETE", "/api/v1/finance/tax-rates/{id}"],
      ["System", "settings read (company, numbering, terms)", "GET", "/api/v1/settings"], ["System", "settings write (document numbering…)", "PUT", "/api/v1/settings/{key}"],
      ["System", "users list", "GET", "/api/v1/users"], ["System", "user read", "GET", "/api/v1/users/{id}"], ["System", "user create", "POST", "/api/v1/users"], ["System", "user edit", "PATCH", "/api/v1/users/{id}"],
      ["System", "roles list", "GET", "/api/v1/roles"], ["System", "role create", "POST", "/api/v1/roles"], ["System", "permissions catalogue", "GET", "/api/v1/permissions"],
      ["System", "audit logs", "GET", "/api/v1/audit"], ["System", "activity feed", "GET", "/api/v1/activity"], ["System", "own profile", "GET", "/api/v1/users/me"], ["System", "notifications", "GET", "/api/v1/notifications"],
      ["System", "global search", "GET", "/api/v1/search", "q=fin"],
      ["Customers", "list", "GET", "/api/v1/customers"], ["Customers", "read one", "GET", "/api/v1/customers/{id}"], ["Customers", "stats", "GET", "/api/v1/customers/{id}/stats"], ["Customers", "create", "POST", "/api/v1/customers"],
      ["Customers", "edit", "PATCH", "/api/v1/customers/{id}"], ["Customers", "add contact", "POST", "/api/v1/customers/{id}/contacts"], ["Customers", "add note", "POST", "/api/v1/customers/{id}/notes"],
      ["Customers", "leads / pipeline", "GET", "/api/v1/leads"],
      ["Rental", "requests list", "GET", "/api/v1/rentals/requests"], ["Rental", "quotations list", "GET", "/api/v1/rental-quotations"], ["Rental", "quotation read", "GET", "/api/v1/rental-quotations/{id}"],
      ["Rental", "orders list", "GET", "/api/v1/rental-orders"], ["Rental", "order read", "GET", "/api/v1/rental-orders/{id}"], ["Rental", "order profitability", "GET", "/api/v1/rental-orders/{id}/profitability"],
      ["Rental", "order edit", "PATCH", "/api/v1/rental-orders/{id}"], ["Rental", "order confirm", "POST", "/api/v1/rental-orders/{id}/confirm"], ["Rental", "order transition", "POST", "/api/v1/rental-orders/{id}/transition"],
      ["Rental", "orders calendar", "GET", "/api/v1/rental-orders/calendar", "from=2026-12-01&to=2026-12-31"], ["Rental", "equipment catalog", "GET", "/api/v1/equipment"], ["Rental", "equipment pricing", "GET", "/api/v1/equipment/{id}/pricing"],
      ["Events", "briefs list", "GET", "/api/v1/events/briefs"], ["Events", "projects list", "GET", "/api/v1/events/projects"], ["Events", "project read", "GET", "/api/v1/events/projects/{id}"],
      ["Events", "project profitability", "GET", "/api/v1/events/projects/{id}/profitability"], ["Events", "project invoices", "GET", "/api/v1/events/projects/{id}/invoices"], ["Events", "project documents", "GET", "/api/v1/events/projects/{id}/documents"],
      ["Events", "project requirements", "GET", "/api/v1/events/projects/{id}/requirements"], ["Events", "project create", "POST", "/api/v1/events/projects"], ["Events", "project edit", "PATCH", "/api/v1/events/projects/{id}"],
      ["Events", "project transition", "POST", "/api/v1/events/projects/{id}/transition"], ["Events", "budgets list", "GET", "/api/v1/event-budgets"], ["Events", "budget read", "GET", "/api/v1/event-budgets/{id}"],
      ["Events", "budget edit", "PATCH", "/api/v1/event-budgets/{id}"], ["Events", "budget approve", "POST", "/api/v1/event-budgets/{id}/approve"], ["Events", "proposals list", "GET", "/api/v1/event-proposals"],
      ["Events", "proposal read", "GET", "/api/v1/event-proposals/{id}"], ["Events", "proposal PDF", "GET", "/api/v1/event-proposals/{id}/pdf"], ["Events", "proposal approve", "POST", "/api/v1/event-proposals/{id}/approve"],
      ["Events", "tasks list", "GET", "/api/v1/tasks"],
      ["Suppliers & procurement", "suppliers list", "GET", "/api/v1/suppliers"], ["Suppliers & procurement", "supplier read", "GET", "/api/v1/suppliers/{id}"], ["Suppliers & procurement", "supplier rate cards", "GET", "/api/v1/suppliers/{id}/rate-cards"],
      ["Suppliers & procurement", "supplier purchase orders", "GET", "/api/v1/suppliers/{id}/purchase-orders"], ["Suppliers & procurement", "supplier create", "POST", "/api/v1/suppliers"], ["Suppliers & procurement", "supplier edit", "PATCH", "/api/v1/suppliers/{id}"],
      ["Suppliers & procurement", "purchase orders list", "GET", "/api/v1/procurement/orders"], ["Suppliers & procurement", "purchase order read", "GET", "/api/v1/procurement/orders/{id}"], ["Suppliers & procurement", "purchase order PDF", "GET", "/api/v1/procurement/orders/{id}/pdf"],
      ["Suppliers & procurement", "purchase order create", "POST", "/api/v1/procurement/orders"], ["Suppliers & procurement", "purchase order transition", "POST", "/api/v1/procurement/orders/{id}/transition"],
      ["Staff", "directory", "GET", "/api/v1/workforce/directory"], ["Staff", "employees list", "GET", "/api/v1/workforce/employees"], ["Staff", "freelancers list", "GET", "/api/v1/workforce/freelancers"],
      ["Staff", "staff profile", "GET", "/api/v1/workforce/staff/{type}/{id}"], ["Staff", "staff rates", "GET", "/api/v1/workforce/staff/{type}/{id}/rates"], ["Staff", "timesheets list", "GET", "/api/v1/workforce/timesheets"],
      ["Staff", "timesheets approve", "POST", "/api/v1/workforce/timesheets/approve"], ["Staff", "assignments list", "GET", "/api/v1/workforce/assignments"], ["Staff", "employee create", "POST", "/api/v1/workforce/employees"],
      ["Operations", "inventory balances", "GET", "/api/v1/inventory/balances"], ["Operations", "stock movements", "GET", "/api/v1/inventory/movements"], ["Operations", "warehouses", "GET", "/api/v1/warehouses"],
      ["Operations", "deliveries", "GET", "/api/v1/logistics/deliveries"], ["Operations", "vehicles", "GET", "/api/v1/logistics/vehicles"], ["Operations", "maintenance", "GET", "/api/v1/inventory/maintenance"],
    ];
    const rows: any[] = [];
    const wrong: string[] = [];
    for (const [area, action, method, template, qs] of P) {
      const need = declared(method, template);
      expect(need, `${method} ${template} exists in the OpenAPI document`).toBeDefined();
      const row: any = { area, action, method, path: template, requires: need };
      for (const [role, a] of [["accountant", acc], ["finance_manager", fm]] as const) {
        const r = await a.raw(method, `${fill(template)}${qs ? `?${qs}` : ""}`, method === "GET" ? undefined : {});
        const allowed = r.status !== 403 && r.status !== 401;
        row[role] = { status: r.status, allowed };
        if (r.status >= 500) wrong.push(`${role}: ${method} ${template} answered ${r.status}: ${r.text.slice(0, 160)}`);
        if (allowed !== allowedBy(perms[role]!, need!)) wrong.push(`${role}: ${method} ${template} is ${allowed ? "allowed" : "refused"} (${r.status}) but the role ${allowedBy(perms[role]!, need!) ? "holds" : "lacks"} ${need!.join(" | ")}`);
      }
      rows.push(row);
    }
    matrix.api = rows;
    console.log(`[matrix] API actions (HTTP status; 403 = refused, anything else = passed the permission check)\n${rows.map((r) => `  ${`${r.area} — ${r.action}`.padEnd(58)} ${`${r.method} ${r.path}`.padEnd(62)} accountant: ${r.accountant.allowed ? "ALLOWED" : "refused"} (${r.accountant.status})  finance_manager: ${r.finance_manager.allowed ? "ALLOWED" : "refused"} (${r.finance_manager.status})`).join("\n")}`);

    // The same rule over every documented operation (no request made): how much of the API each role may call.
    matrix.declared = {};
    for (const role of ["accountant", "finance_manager"]) {
      const ops: { method: string; path: string; allowed: boolean }[] = [];
      for (const [p, item] of Object.entries(spec.paths as Record<string, Record<string, any>>)) for (const [m, op] of Object.entries(item)) {
        if (p.startsWith("/api/v1/public/") || !op || typeof op !== "object") continue;
        ops.push({ method: m.toUpperCase(), path: p, allowed: allowedBy(perms[role]!, op["x-permissions"] ?? []) });
      }
      const writes = ops.filter((o) => o.allowed && o.method !== "GET");
      matrix.declared[role] = { operations: ops.length, allowed: ops.filter((o) => o.allowed).length, allowedWrites: writes.map((o) => `${o.method} ${o.path}`) };
      console.log(`[matrix] ${role}: ${matrix.declared[role].allowed} of ${ops.length} documented operations allowed by its permissions, ${writes.length} of them writes. Writes outside finance: ${writes.filter((o) => !/\/(invoices|credit-notes|payments|expenses|finance)\b/.test(o.path)).map((o) => `${o.method} ${o.path.replace("/api/v1", "")}`).join(", ")}`);
    }

    /* What the lists really return (row-level security can trim a list the route lets through). */
    const lists = ["/api/v1/customers", "/api/v1/rental-orders", "/api/v1/events/projects", "/api/v1/suppliers", "/api/v1/invoices", "/api/v1/credit-notes", "/api/v1/payments", "/api/v1/expenses", "/api/v1/finance/bills", "/api/v1/finance/deposits",
      "/api/v1/event-budgets", "/api/v1/event-proposals", "/api/v1/rental-quotations", "/api/v1/procurement/orders", "/api/v1/workforce/employees", "/api/v1/workforce/timesheets", "/api/v1/audit", "/api/v1/users"];
    matrix.lists = {};
    for (const path of lists) {
      const entry: any = {};
      for (const [role, a] of [["super_admin", admin], ["accountant", acc], ["finance_manager", fm]] as const) {
        const r = await a.raw("GET", `${path}?pageSize=1`);
        entry[role] = r.status === 200 ? (r.json?.total ?? (Array.isArray(r.json?.data) ? r.json.data.length : "?")) : `refused (${r.status})`;
      }
      matrix.lists[path] = entry;
      for (const role of ["accountant", "finance_manager"]) if (typeof entry[role] === "number" && typeof entry.super_admin === "number" && entry[role] < entry.super_admin) note(`${role}: ${path} lists ${entry[role]} rows where the administrator sees ${entry.super_admin} (row-level filtering).`);
    }
    console.log(`[matrix] rows visible in lists\n${Object.entries(matrix.lists as Record<string, any>).map(([p, e]) => `  ${p.padEnd(36)} admin: ${String(e.super_admin).padEnd(8)} accountant: ${String(e.accountant).padEnd(16)} finance_manager: ${e.finance_manager}`).join("\n")}`);

    /* Sensitive fields each role actually receives, on the records of this simulation. */
    const SENSITIVE = /cost|margin|profit|contract_value|rate|salary|credit_limit|iban|internal_notes|purchase_price|replacement_value|cin|password/i;
    const keysOf = (v: any, prefix = "", out = new Set<string>()): Set<string> => {
      if (Array.isArray(v)) { v.slice(0, 3).forEach((x) => keysOf(x, prefix, out)); return out; }
      if (v && typeof v === "object") for (const [k2, x] of Object.entries(v)) { if (SENSITIVE.test(k2)) out.add(prefix + k2); keysOf(x, `${prefix}${k2}.`, out); }
      return out;
    };
    const employees = await admin.raw("GET", "/api/v1/workforce/employees?pageSize=1");
    const employeeId = employees.json?.data?.[0]?.id;
    const budgets = await admin.raw("GET", "/api/v1/event-budgets?pageSize=1");
    const budgetId = budgets.json?.data?.[0]?.id;
    const someUser = (await admin.get("/api/v1/users?pageSize=1")).data[0]?.id;
    const details: [string, string][] = [
      ["customer", `/api/v1/customers/${S.customer.id}`], ["customer stats", `/api/v1/customers/${S.customer.id}/stats`], ["rental order", `/api/v1/rental-orders/${S.order.id}`],
      ["rental order profitability", `/api/v1/rental-orders/${S.order.id}/profitability`], ["event project", `/api/v1/events/projects/${S.project.id}`], ["event project profitability", `/api/v1/events/projects/${S.project.id}/profitability`],
      ["supplier", `/api/v1/suppliers/${S.supplier.id}`], ["supplier rate cards", `/api/v1/suppliers/${S.supplier.id}/rate-cards`], ["purchase order", `/api/v1/procurement/orders/${S.po.id}`],
      ["financial accounts (IBAN)", "/api/v1/finance/accounts"], ["company settings", "/api/v1/settings"],
      ...(employeeId ? [["employee profile", `/api/v1/workforce/staff/employee/${employeeId}`], ["employee rates", `/api/v1/workforce/staff/employee/${employeeId}/rates`]] as [string, string][] : []),
      ...(budgetId ? [["event budget (margins)", `/api/v1/event-budgets/${budgetId}`]] as [string, string][] : []),
      ...(someUser ? [["another user's account", `/api/v1/users/${someUser}`]] as [string, string][] : []),
    ];
    matrix.sensitive = {};
    for (const [label, path] of details) {
      const entry: any = {};
      for (const [role, a] of [["accountant", acc], ["finance_manager", fm]] as const) {
        const r = await a.raw("GET", path);
        entry[role] = r.status === 200 ? { status: 200, sensitiveFields: [...keysOf(r.json?.data)].sort().slice(0, 25) } : { status: r.status };
        expect(r.status, `${role}: GET ${path}`).toBeLessThan(500);
      }
      matrix.sensitive[label] = entry;
    }
    console.log(`[matrix] sensitive records\n${Object.entries(matrix.sensitive as Record<string, any>).map(([l, e]) => `  ${l.padEnd(30)} accountant: ${e.accountant.status === 200 ? `200 [${e.accountant.sensitiveFields.join(", ")}]` : `refused (${e.accountant.status})`}\n  ${"".padEnd(30)} finance_manager: ${e.finance_manager.status === 200 ? `200 [${e.finance_manager.sensitiveFields.join(", ")}]` : `refused (${e.finance_manager.status})`}`).join("\n")}`);

    /* The audit trail carries the old and new values of every row: what it shows the finance manager of tables the role cannot read itself. */
    matrix.auditExposure = {};
    for (const table of ["user_roles", "profiles", "leads", "rental_requests", "equipment_pricing", "staff_rates", "employees", "event_budget_items", "settings"]) {
      const viaAudit = await fm.raw("GET", `/api/v1/audit?table=${table}&pageSize=1`);
      matrix.auditExposure[table] = viaAudit.status === 200 ? { rows: viaAudit.json.total, withValues: Boolean(viaAudit.json.data?.[0]?.new_data ?? viaAudit.json.data?.[0]?.old_data) } : `refused (${viaAudit.status})`;
    }
    console.log(`[matrix] audit trail as finance_manager (rows with old/new values, per table): ${JSON.stringify(matrix.auditExposure)}`);

    /* Real settings actions (the gate probes above only prove the permission check). */
    const code = `S${String(RUN).slice(-6)}`;
    await acc.expectError("POST", "/api/v1/finance/tax-rates", 403, { code, name: `${TAG} taux`, ratePercent: 5, isActive: false });
    const tr = (await fm.post("/api/v1/finance/tax-rates", { code, name: `${TAG} taux`, ratePercent: 5, isActive: false })).data;
    await acc.expectError("PATCH", `/api/v1/finance/tax-rates/${tr.id}`, 403, { ratePercent: 6 });
    const tr2 = (await fm.patch(`/api/v1/finance/tax-rates/${tr.id}`, { ratePercent: 6 })).data;
    expect({ rate: Number(tr2.rate_percent), active: tr2.is_active, isDefault: tr2.is_default }, "changing the rate does not re-activate it").toEqual({ rate: 6, active: false, isDefault: false });
    await acc.expectError("DELETE", `/api/v1/finance/tax-rates/${tr.id}`, 403);
    await fm.del(`/api/v1/finance/tax-rates/${tr.id}`);
    await fm.expectError("DELETE", `/api/v1/finance/tax-rates/${S.rate.r19}`, 409); // a rate in use cannot be deleted
    await acc.expectError("POST", "/api/v1/finance/accounts", 403, { code, name: `${TAG} caisse`, type: "CASH", isActive: false });
    const account = (await fm.post("/api/v1/finance/accounts", { code, name: `${TAG} caisse`, type: "CASH", isActive: false })).data;
    const account2 = (await fm.patch(`/api/v1/finance/accounts/${account.id}`, { name: `${TAG} caisse 2` })).data;
    expect({ type: account2.type, active: account2.is_active }, "renaming an account keeps its type and state").toEqual({ type: "CASH", active: false });
    await fm.del(`/api/v1/finance/accounts/${account.id}`);
    await fm.expectError("DELETE", `/api/v1/finance/accounts/${S.cash}`, 409); // an account with movements cannot be deleted
    // Document numbering and company identity: neither role may change them.
    for (const a of [acc, fm]) await a.expectError("PUT", "/api/v1/settings/numbering.invoice", 403, { value: { prefix: "X" } });
    // The accountant's invoice-line "equipment" picker: the role cannot read the catalog.
    const eqAcc = await acc.raw("GET", "/api/v1/equipment?pageSize=1");
    if (eqAcc.status === 403) note("accountant: no access to the equipment catalog (catalog.equipment.read), so the optional equipment picker on invoice lines is always empty for this role.");

    matrix.wrong = wrong;
    for (const w of wrong) console.log(`[defect] ${w}`);
    expect(wrong, "API answers that contradict the role's permissions, or server errors").toEqual([]);
  });

  stage(11, "direct database API: what the session token allows outside the admin API", async () => {
    // The browser holds the Supabase URL, the public key and the user's session token: any signed-in user can
    // call the database REST API directly. Row-level security and triggers are the only protection there.
    const env = readFileSync(path.resolve(__dirname, "../../../.env.local"), "utf8");
    const supabaseUrl = /^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m.exec(env)![1]!.trim();
    const anonKey = /^NEXT_PUBLIC_SUPABASE_ANON_KEY=(.+)$/m.exec(env)![1]!.trim();
    expect(supabaseUrl, "local stack only").toMatch(/^http:\/\/(127\.0\.0\.1|localhost):/);
    const tokenOf = async (a: Actor) => {
      const parts = (await a.context.cookies()).filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name)).sort((x, y) => x.name.localeCompare(y.name));
      const rawValue = decodeURIComponent(parts.map((c) => c.value).join(""));
      const json = rawValue.startsWith("base64-") ? Buffer.from(rawValue.slice(7), "base64").toString("utf8") : rawValue;
      return JSON.parse(json).access_token as string;
    };
    const rest = async (a: Actor, method: string, pathAndQuery: string, body?: unknown) => {
      const res = await a.context.request.fetch(`${supabaseUrl}/rest/v1/${pathAndQuery}`, {
        method, failOnStatusCode: false, data: body === undefined ? undefined : JSON.stringify(body),
        headers: { apikey: anonKey, Authorization: `Bearer ${await tokenOf(a)}`, "Content-Type": "application/json", Prefer: "return=representation,count=exact" },
      });
      const text = await res.text();
      let json: any = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
      return { status: res.status(), json, text, range: res.headers()["content-range"] ?? "" };
    };
    /** A write is refused when the database raises an error or changes no row. */
    const refused = (r: { status: number; json: any }) => r.status >= 400 || (Array.isArray(r.json) && r.json.length === 0);
    const row = async (table: string, id: string) => (await sqlQuery<Record<string, any>>(`select * from public.${table} where id = $1`, [id]))[0];

    const b0 = await row("invoices", S.B.id);
    const accountantId = (await acc.get("/api/v1/users/me")).data.userId as string;
    const superAdminRole = (await sqlQuery<{ id: string }>("select id from public.roles where code = 'super_admin'"))[0]!.id;
    const attempts: [string, () => Promise<{ status: number; json: any; text: string }>][] = [
      ["edit the notes and due date of an issued invoice", () => rest(acc, "PATCH", `invoices?id=eq.${S.B.id}`, { notes: "edited directly", due_date: "2031-01-01" })],
      ["mark an invoice as paid without a payment", () => rest(acc, "PATCH", `invoices?id=eq.${S.B.id}`, { status: "PAID", paid_total: b0!.total })],
      ["change the total of an issued invoice", () => rest(acc, "PATCH", `invoices?id=eq.${S.B.id}`, { total: 1 })],
      ["delete an issued invoice", () => rest(acc, "DELETE", `invoices?id=eq.${S.B.id}`)],
      ["delete a line of an issued invoice", () => rest(acc, "DELETE", `invoice_items?invoice_id=eq.${S.B.id}`)],
      ["insert an invoice already issued with a chosen number", () => rest(acc, "POST", "invoices", { customer_id: S.customer.id, division: "RENTAL", status: "ISSUED", invoice_number: "FAC-2026-99999" })],
      ["insert a confirmed payment without record_payment", () => rest(acc, "POST", "payments", { direction: "INBOUND", method: "CASH", amount: 1, status: "CONFIRMED", payment_number: "", customer_id: S.customer.id })],
      ["allocate a payment by inserting the allocation row", () => rest(acc, "POST", "payment_allocations", { payment_id: S.p3, invoice_id: S.B.id, amount: 1 })],
      ["cancel a payment by editing its status", () => rest(acc, "PATCH", `payments?id=eq.${S.p1}`, { status: "CANCELLED" })],
      ["delete a payment", () => rest(acc, "DELETE", `payments?id=eq.${S.p1}`)],
      ["delete an issued credit note", () => rest(acc, "DELETE", `credit_notes?id=eq.${S.cn1}`)],
      ["change the total of an issued credit note", () => rest(acc, "PATCH", `credit_notes?id=eq.${S.cn1}`, { total: 1 })],
      ["mark a supplier bill as paid without a payment", () => rest(acc, "PATCH", `supplier_bills?id=eq.${S.bill3}`, { status: "PAID", paid_total: 119 })],
      ["delete an approved supplier bill", () => rest(acc, "DELETE", `supplier_bills?id=eq.${S.bill3}`)],
      ["approve-and-pay an expense without finance.expenses.approve", () => rest(acc, "PATCH", `expenses?id=eq.${S.exp3}`, { status: "PAID" })],
      ["change a deposit", () => rest(acc, "PATCH", `rental_deposits?id=eq.${S.deposit}`, { status: "HELD", retained_amount: 0, refunded_amount: 0 })],
      ["write a ledger line", () => rest(acc, "POST", "financial_transactions", { account_id: S.cash, type: "PAYMENT_IN", amount: 1000, currency: "TND", description: "direct" })],
      ["change a tax rate", () => rest(acc, "PATCH", `tax_rates?id=eq.${S.rate.r19}`, { rate_percent: 1 })],
      ["grant itself a role", () => rest(acc, "POST", "user_roles", { user_id: accountantId, role_id: superAdminRole })],
    ];
    const open: string[] = [];
    S.matrix.direct = {};
    for (const [label, attempt] of attempts) {
      const r = await attempt();
      S.matrix.direct[label] = refused(r) ? `refused (${r.status}${r.json?.code ? ` ${r.json.code}` : ""})` : `ACCEPTED (${r.status})`;
      if (!refused(r)) open.push(`accountant can ${label} through the database API: ${r.status} ${r.text.slice(0, 160)}`);
    }
    // Undo whatever a regressed database would have accepted, so that a failure here does not damage the shared data.
    await sqlQuery("delete from public.user_roles where user_id = $1 and role_id = $2", [accountantId, superAdminRole]);
    await sqlQuery("delete from public.invoices where invoice_number = 'FAC-2026-99999'");
    await sqlQuery("delete from public.financial_transactions where description = 'direct' and amount = 1000 and reference_id is null");
    await sqlQuery("select public.cancel_payment(id, 'direct insert probe') from public.payments where customer_id = $1 and amount = 1 and reference is null and status = 'CONFIRMED'", [S.customer.id]);
    console.log(`[matrix] direct database API as accountant\n${Object.entries(S.matrix.direct as Record<string, string>).map(([l, v]) => `  ${l.padEnd(62)} ${v}`).join("\n")}`);
    // Nothing moved.
    const b1 = await row("invoices", S.B.id);
    expect({ status: b1!.status, notes: b1!.notes, due: String(b1!.due_date), total: b1!.total, paid: b1!.paid_total }).toEqual({ status: b0!.status, notes: b0!.notes, due: String(b0!.due_date), total: b0!.total, paid: b0!.paid_total });
    expect((await sqlQuery("select id from public.invoice_items where invoice_id = $1", [S.B.id])).length).toBe(2);
    expect((await row("payments", S.p1))!.status).toBe("CONFIRMED");
    expect((await row("credit_notes", S.cn1))!.status).toBe("APPLIED");
    expect((await row("supplier_bills", S.bill3))!.status).toBe("APPROVED");
    expect((await row("expenses", S.exp3))!.status).toBe("APPROVED");
    expect((await row("rental_deposits", S.deposit))!.status).toBe("PARTIALLY_RETAINED");
    expect(Number((await row("tax_rates", S.rate.r19))!.rate_percent)).toBe(19);
    expect(open, "writes the admin API refuses but the database API accepts").toEqual([]);
    // What stays possible, as designed: the same edits the admin API offers (internal notes on an issued invoice).
    expect((await rest(acc, "PATCH", `invoices?id=eq.${S.B.id}`, { internal_notes: "note via REST" })).status).toBe(200);

    /* Read exposure: rows each role can read straight from the tables, against the real row count. */
    const tables = ["profiles", "user_roles", "roles", "role_permissions", "employees", "freelancers", "staff_rates", "staff_timesheets", "event_budgets", "event_budget_items", "event_proposals", "event_proposal_items",
      "equipment", "equipment_pricing", "purchase_orders", "supplier_rate_cards", "rental_quotations", "leads", "audit_logs", "user_activity_logs", "settings", "email_logs", "numbering_sequences",
      "financial_accounts", "financial_transactions", "project_cost_allocations", "customers", "customer_notes", "invoices", "payments", "expenses", "supplier_bills"];
    S.matrix.tables = {};
    for (const t of tables) {
      const total = Number((await sqlQuery<{ n: string }>(`select count(*) n from public.${t}`))[0]!.n);
      const entry: any = { total };
      for (const [role, a] of [["accountant", acc], ["finance_manager", fm]] as const) {
        const r = await rest(a, "GET", `${t}?select=*&limit=1`);
        entry[role] = r.status < 300 ? Number(r.range.split("/")[1] ?? 0) : `refused (${r.status})`;
      }
      S.matrix.tables[t] = entry;
    }
    console.log(`[matrix] rows readable straight from the database tables (role / all rows)\n${Object.entries(S.matrix.tables as Record<string, any>).map(([t, e]) => `  ${t.padEnd(26)} accountant: ${String(e.accountant).padEnd(14)} finance_manager: ${String(e.finance_manager).padEnd(14)} of ${e.total}`).join("\n")}`);
    // The accountant must not read staff pay, budgets and margins, the audit trail or other users' roles.
    for (const t of ["employees", "freelancers", "staff_rates", "staff_timesheets", "event_budgets", "event_budget_items", "event_proposals", "audit_logs", "equipment_pricing", "purchase_orders"]) {
      expect(S.matrix.tables[t].accountant === 0 || String(S.matrix.tables[t].accountant).startsWith("refused"), `accountant reads ${t} directly`).toBe(true);
    }

    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(path.join(OUT_DIR, "access-matrix.json"), JSON.stringify(S.matrix, null, 1));
    console.log(`[findings]\n${(S.findings as string[]).map((f, i) => `  ${i + 1}. ${f}`).join("\n")}`);
  });
});
