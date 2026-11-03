/**
 * Finance PDF generators: INVOICE (Tunisian facture) and CREDIT_NOTE (avoir).
 * Registered with the shared generator registry; called through generateDocument().
 */
import { Text, View } from "@react-pdf/renderer";
import type { TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { dec, formatMoney, sumMoney, toMoneyString } from "@wiievent/shared/money";
import { formatTunisDate } from "@wiievent/shared/dates";
import { BrandedDocument, colors, styles, type Company } from "@/server/pdf/base";
import { companyIdentity, registerGenerator } from "@/server/pdf/generate";
import { renderAndStore } from "@/server/pdf/storage";
import { amountInWordsSentence } from "./amount-in-words";

type Db = TypedSupabaseClient;

/* ───────────── helpers ───────────── */

/** Amount without currency, French grouping, PDF-safe spaces. */
function amt(v: number | string | null | undefined, currency = "TND"): string {
  return formatMoney(v ?? 0, currency).replace(` ${currency}`, "").replace(/[  ]/g, " ");
}
function qty(v: number | string): string {
  const d = dec(v);
  return (d.isInteger() ? d.toFixed(0) : d.toFixed(2)).replace(".", ",");
}
function pct(v: number | string): string {
  const d = dec(v);
  return `${(d.isInteger() ? d.toFixed(0) : d.toFixed(2)).replace(".", ",")} %`;
}
const fr = (d: string | null | undefined) => (d ? formatTunisDate(d) : "—");

interface Snapshot { name?: string; displayName?: string; number?: string; taxId?: string | null; email?: string | null; phone?: string | null; address?: { line1?: string; line2?: string | null; city?: string; postal_code?: string | null; region?: string | null; country?: string } | null }

async function draftSnapshot(db: Db, customerId: string): Promise<Snapshot> {
  const { data: c } = await db.from("customers").select("customer_number,display_name,legal_name,tax_id,email,phone,customer_addresses(line1,line2,city,postal_code,region,country,is_billing,is_default)").eq("id", customerId).maybeSingle();
  if (!c) return {};
  const addresses = [...(c.customer_addresses ?? [])].sort((a, b) => Number(b.is_billing) - Number(a.is_billing) || Number(b.is_default) - Number(a.is_default));
  return { name: c.legal_name ?? c.display_name, displayName: c.display_name, number: c.customer_number, taxId: c.tax_id, email: c.email, phone: c.phone, address: addresses[0] ?? null };
}

async function bankAccount(db: Db) {
  const { data } = await db.from("financial_accounts").select("name,bank_name,iban,bic,type").eq("is_default", true).eq("is_active", true).maybeSingle();
  if (data?.iban) return data;
  const { data: anyBank } = await db.from("financial_accounts").select("name,bank_name,iban,bic,type").eq("type", "BANK").eq("is_active", true).not("iban", "is", null).limit(1).maybeSingle();
  return anyBank ?? data ?? null;
}

interface Line { description: string; quantity: number; unit_price: number; discount_percent: number; discount: number; tax_rate_percent: number; net: number; tax: number; total: number; unit?: string }

const COLS = [
  { key: "description", label: "Désignation", width: "38%", right: false },
  { key: "quantity", label: "Qté", width: "8%", right: true },
  { key: "unitPrice", label: "P.U. HT", width: "14%", right: true },
  { key: "discount", label: "Remise", width: "12%", right: true },
  { key: "tax", label: "TVA", width: "9%", right: true },
  { key: "net", label: "Total HT", width: "19%", right: true },
] as const;

function FrenchLines({ lines, currency }: { lines: Line[]; currency: string }) {
  return (
    <View>
      <View style={styles.tableHead}>
        {COLS.map((c) => <Text key={c.key} style={[styles.th, { width: c.width }, c.right ? styles.right : {}]}>{c.label}</Text>)}
      </View>
      {lines.map((l, i) => {
        const cells: Record<(typeof COLS)[number]["key"], string> = {
          description: l.description, quantity: qty(l.quantity), unitPrice: amt(l.unit_price, currency),
          discount: Number(l.discount) !== 0 ? (Number(l.discount_percent) > 0 ? `${pct(l.discount_percent)}` : amt(l.discount, currency)) : "—",
          tax: pct(l.tax_rate_percent), net: amt(l.net, currency),
        };
        return (
          <View key={i} style={styles.tableRow} wrap={false}>
            {COLS.map((c) => <Text key={c.key} style={[{ width: c.width }, c.right ? styles.right : {}, Number(l.net) < 0 && c.key === "net" ? { color: colors.muted } : {}]}>{cells[c.key]}</Text>)}
          </View>
        );
      })}
    </View>
  );
}

function vatBreakdown(lines: Line[]) {
  const by = new Map<string, { base: number[]; tax: number[] }>();
  for (const l of lines) {
    const k = dec(l.tax_rate_percent).toFixed(3);
    const e = by.get(k) ?? { base: [], tax: [] };
    e.base.push(l.net); e.tax.push(l.tax); by.set(k, e);
  }
  return [...by.entries()].sort(([a], [b]) => Number(b) - Number(a)).map(([rate, e]) => ({ rate, base: toMoneyString(sumMoney(e.base)), tax: toMoneyString(sumMoney(e.tax)) }));
}

function FrenchTotals({ rows, grand, currency }: { rows: { label: string; value: string }[]; grand: { label: string; value: string }; currency: string }) {
  return (
    <View style={styles.totals}>
      {rows.map((r) => <View key={r.label} style={styles.totalRow}><Text style={styles.muted}>{r.label}</Text><Text>{r.value} {currency}</Text></View>)}
      <View style={[styles.totalRow, styles.grand]}><Text>{grand.label}</Text><Text>{grand.value} {currency}</Text></View>
    </View>
  );
}

function Party({ title, s }: { title: string; s: Snapshot }) {
  const a = s.address;
  return (
    <View style={[styles.box, { width: "48%" }]}>
      <Text style={styles.eyebrow}>{title}</Text>
      <Text style={[styles.bold, { marginTop: 2 }]}>{s.name ?? s.displayName ?? "—"}</Text>
      {a?.line1 ? <Text>{a.line1}{a.line2 ? `, ${a.line2}` : ""}</Text> : null}
      {a?.city ? <Text>{[a.postal_code, a.city].filter(Boolean).join(" ")}{a.country && a.country !== "TN" ? ` — ${a.country}` : ""}</Text> : null}
      {s.taxId ? <Text>Matricule fiscal : {s.taxId}</Text> : null}
      {s.number ? <Text style={styles.muted}>Code client : {s.number}</Text> : null}
      {s.email ? <Text style={styles.muted}>{s.email}</Text> : null}
    </View>
  );
}

/* ───────────── Invoice ───────────── */

const KIND_TITLE: Record<string, string> = { STANDARD: "Facture", FINAL: "Facture", DEPOSIT: "Facture d'acompte", PROFORMA: "Facture proforma" };

interface InvoiceData {
  id: string; status: string; kind: string; invoice_number: string | null; draft_reference: string; currency: string; issue_date: string | null; due_date: string | null;
  subtotal: number; discount_total: number; net_total: number; tax_total: number; total: number; paid_total: number; credited_total: number; balance_due: number | null;
  payment_terms: string | null; notes: string | null; customer_id: string; customer_snapshot: unknown;
  rental_order: { order_number: string } | null; event_project: { project_number: string; title: string } | null;
}

function InvoicePdf({ inv, lines, customer, company, bank }: { inv: InvoiceData; lines: Line[]; customer: Snapshot; company: Company; bank: Awaited<ReturnType<typeof bankAccount>> }) {
  const cur = inv.currency;
  const isDraft = inv.status === "DRAFT";
  const number = inv.invoice_number ?? `BROUILLON ${inv.draft_reference}`;
  const meta = [
    { label: "Date", value: fr(inv.issue_date) },
    { label: "Échéance", value: fr(inv.due_date) },
    ...(inv.rental_order ? [{ label: "Commande", value: inv.rental_order.order_number }] : []),
    ...(inv.event_project ? [{ label: "Projet", value: inv.event_project.project_number }] : []),
    { label: "Devise", value: cur },
  ];
  const vat = vatBreakdown(lines);
  const totalsRows = [
    { label: "Total HT brut", value: amt(inv.subtotal, cur) },
    ...(Number(inv.discount_total) !== 0 ? [{ label: "Remises", value: `-${amt(inv.discount_total, cur)}` }] : []),
    { label: "Total HT net", value: amt(inv.net_total, cur) },
    ...vat.map((v) => ({ label: `TVA ${pct(v.rate)} sur ${amt(v.base, cur)}`, value: amt(v.tax, cur) })),
  ];
  const paidRows = !isDraft && (Number(inv.paid_total) > 0 || Number(inv.credited_total) > 0)
    ? [
        ...(Number(inv.paid_total) > 0 ? [{ label: "Déjà réglé", value: amt(inv.paid_total, cur) }] : []),
        ...(Number(inv.credited_total) > 0 ? [{ label: "Avoirs", value: amt(inv.credited_total, cur) }] : []),
      ]
    : [];
  return (
    <BrandedDocument title={`${KIND_TITLE[inv.kind] ?? "Facture"} ${number}`} company={company} docTitle={isDraft ? `${KIND_TITLE[inv.kind] ?? "Facture"} (brouillon)` : KIND_TITLE[inv.kind] ?? "Facture"} docNumber={number} meta={meta}
      footerNote={`${company.legalName ?? company.name}${company.taxId ? ` · MF ${company.taxId}` : ""}${company.address ? ` · ${company.address}` : ""}`}>
      <View style={[styles.row, { justifyContent: "space-between", marginBottom: 14 }]}>
        <Party title="Facturé à" s={customer} />
        <View style={{ width: "48%" }}>
          {inv.event_project ? <Text style={styles.muted}>Événement : {inv.event_project.title}</Text> : null}
          {inv.notes ? <Text style={{ marginTop: 4 }}>{inv.notes}</Text> : null}
          {isDraft ? <Text style={[styles.bold, { marginTop: 6, color: colors.voltage }]}>Document provisoire — non valable comme facture.</Text> : null}
          {inv.status === "CANCELLED" ? <Text style={[styles.bold, { marginTop: 6, color: "#D64545" }]}>FACTURE ANNULÉE</Text> : null}
        </View>
      </View>
      <FrenchLines lines={lines} currency={cur} />
      <FrenchTotals rows={totalsRows} grand={{ label: "Total TTC", value: amt(inv.total, cur) }} currency={cur} />
      {paidRows.length ? <FrenchTotals rows={paidRows} grand={{ label: "Reste à payer", value: amt(inv.balance_due, cur) }} currency={cur} /> : null}
      <View style={[styles.box, { marginTop: 14 }]} wrap={false}>
        <Text>Arrêtée la présente facture à la somme de : <Text style={styles.bold}>{amountInWordsSentence(String(inv.total))}</Text> TTC.</Text>
      </View>
      <View style={[styles.row, { justifyContent: "space-between", marginTop: 12 }]} wrap={false}>
        <View style={{ width: "48%" }}>
          <Text style={styles.eyebrow}>Conditions de paiement</Text>
          <Text>{inv.payment_terms ?? "Paiement à réception de facture"}</Text>
          {inv.due_date ? <Text>Échéance : {fr(inv.due_date)}</Text> : null}
        </View>
        {bank ? (
          <View style={{ width: "48%" }}>
            <Text style={styles.eyebrow}>Coordonnées bancaires</Text>
            {bank.bank_name ? <Text>{bank.bank_name}</Text> : null}
            {bank.iban ? <Text>RIB / IBAN : {bank.iban}</Text> : <Text>{bank.name}</Text>}
            {bank.bic ? <Text>BIC : {bank.bic}</Text> : null}
          </View>
        ) : null}
      </View>
    </BrandedDocument>
  );
}

registerGenerator("INVOICE", async (db, invoiceId, actorId) => {
  const { data: inv } = await db.from("invoices").select("*,rental_order:rental_orders!invoices_rental_order_id_fkey(order_number),event_project:event_projects!invoices_event_project_id_fkey(project_number,title)").eq("id", invoiceId).maybeSingle();
  if (!inv) throw errors.notFound("Invoice", invoiceId);
  const { data: items } = await db.from("invoice_items").select("description,quantity,unit,unit_price,discount_percent,discount,tax_rate_percent,net,tax,total").eq("invoice_id", invoiceId).order("sort_order");
  const [company, bank] = await Promise.all([companyIdentity(db), bankAccount(db)]);
  const customer = (inv.customer_snapshot as Snapshot | null) ?? (await draftSnapshot(db, inv.customer_id));
  const label = inv.invoice_number ?? inv.draft_reference;
  const stored = await renderAndStore(db, <InvoicePdf inv={inv as unknown as InvoiceData} lines={(items ?? []) as Line[]} customer={customer} company={company} bank={bank} />, {
    kind: "INVOICE", title: `${KIND_TITLE[inv.kind] ?? "Facture"} ${label}`, entityType: "invoice", entityId: invoiceId, number: label, customerId: inv.customer_id,
    metadata: { status: inv.status, total: inv.total, generatedBy: actorId ?? null },
  });
  await db.from("invoices").update({ document_id: stored.id }).eq("id", invoiceId);
  return stored;
});

/* ───────────── Credit note ───────────── */

interface CreditNoteData {
  id: string; status: string; credit_note_number: string | null; currency: string; issue_date: string | null; reason: string; subtotal: number; discount_total: number; net_total: number; tax_total: number; total: number;
  invoice: { invoice_number: string | null; issue_date: string | null; total: number; customer_snapshot: unknown; customer_id: string } | null;
}

function CreditNotePdf({ cn, lines, customer, company }: { cn: CreditNoteData; lines: Line[]; customer: Snapshot; company: Company }) {
  const cur = cn.currency;
  const number = cn.credit_note_number ?? "BROUILLON";
  const vat = vatBreakdown(lines);
  return (
    <BrandedDocument title={`Avoir ${number}`} company={company} docTitle={cn.status === "DRAFT" ? "Avoir (brouillon)" : "Avoir"} docNumber={number}
      meta={[{ label: "Date", value: fr(cn.issue_date) }, { label: "Facture", value: cn.invoice?.invoice_number ?? "—" }, { label: "Du", value: fr(cn.invoice?.issue_date) }, { label: "Devise", value: cur }]}
      footerNote={`${company.legalName ?? company.name}${company.taxId ? ` · MF ${company.taxId}` : ""}`}>
      <View style={[styles.row, { justifyContent: "space-between", marginBottom: 14 }]}>
        <Party title="Client" s={customer} />
        <View style={{ width: "48%" }}>
          <Text style={styles.eyebrow}>Objet</Text>
          <Text>Avoir sur la facture {cn.invoice?.invoice_number ?? "—"} ({amt(cn.invoice?.total, cur)} {cur} TTC).</Text>
          <Text style={{ marginTop: 4 }}>Motif : {cn.reason}</Text>
          {cn.status === "DRAFT" ? <Text style={[styles.bold, { marginTop: 6, color: colors.voltage }]}>Document provisoire.</Text> : null}
        </View>
      </View>
      <FrenchLines lines={lines} currency={cur} />
      <FrenchTotals
        rows={[{ label: "Total HT", value: amt(cn.net_total, cur) }, ...vat.map((v) => ({ label: `TVA ${pct(v.rate)} sur ${amt(v.base, cur)}`, value: amt(v.tax, cur) }))]}
        grand={{ label: "Total avoir TTC", value: amt(cn.total, cur) }} currency={cur} />
      <View style={[styles.box, { marginTop: 14 }]} wrap={false}>
        <Text>Arrêté le présent avoir à la somme de : <Text style={styles.bold}>{amountInWordsSentence(String(cn.total))}</Text> TTC, venant en déduction de la facture {cn.invoice?.invoice_number ?? ""}.</Text>
      </View>
    </BrandedDocument>
  );
}

registerGenerator("CREDIT_NOTE", async (db, creditNoteId, actorId) => {
  const { data: cn } = await db.from("credit_notes").select("*,invoice:invoices!credit_notes_invoice_id_fkey(invoice_number,issue_date,total,customer_snapshot,customer_id)").eq("id", creditNoteId).maybeSingle();
  if (!cn) throw errors.notFound("Credit note", creditNoteId);
  const { data: items } = await db.from("credit_note_items").select("description,quantity,unit_price,discount_percent,discount,tax_rate_percent,net,tax,total").eq("credit_note_id", creditNoteId).order("sort_order");
  const company = await companyIdentity(db);
  const inv = cn.invoice as CreditNoteData["invoice"];
  const customer = (inv?.customer_snapshot as Snapshot | null) ?? (await draftSnapshot(db, cn.customer_id));
  const label = cn.credit_note_number ?? `AVOIR-BROUILLON-${cn.id.slice(0, 8)}`;
  const stored = await renderAndStore(db, <CreditNotePdf cn={cn as unknown as CreditNoteData} lines={(items ?? []) as Line[]} customer={customer} company={company} />, {
    kind: "CREDIT_NOTE", title: `Avoir ${label}`, entityType: "credit_note", entityId: creditNoteId, number: label, customerId: cn.customer_id,
    metadata: { status: cn.status, total: cn.total, generatedBy: actorId ?? null },
  });
  await db.from("credit_notes").update({ document_id: stored.id }).eq("id", creditNoteId);
  return stored;
});

/** Exported for render tests. */
export { InvoicePdf, CreditNotePdf };
