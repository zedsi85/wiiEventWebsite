import "server-only";
import { Text, View } from "@react-pdf/renderer";
import type { TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { formatTunis, formatTunisDate } from "@wiievent/shared/dates";
import { toMoneyString } from "@wiievent/shared/money";
import { humanize } from "@wiievent/shared/enums";
import { BrandedDocument, LinesTable, Totals, colors, styles, type Company } from "@/server/pdf/base";
import { companyIdentity, registerGenerator } from "@/server/pdf/generate";
import { renderAndStore, type StoredDocument } from "@/server/pdf/storage";
import { supabaseService } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/env";
import { formatAddress } from "@/components/rental/utils";

export { formatAddress };

type Db = TypedSupabaseClient;

const m = (v: number | string | null | undefined) => toMoneyString(v ?? 0);
const qty = (v: number | string) => (Number(v) % 1 === 0 ? String(Number(v)) : Number(v).toFixed(2));

/* ───────────────────────── QUOTATION ───────────────────────── */

interface QuotationData {
  company: Company;
  q: {
    id: string; quotation_number: string; version: number; status: string; currency: string; starts_at: string; ends_at: string; valid_until: string | null;
    subtotal: number; discount_total: number; net_total: number; tax_total: number; total: number; deposit_amount: number;
    payment_terms: string | null; terms_and_conditions: string | null; notes: string | null; delivery_required: boolean; delivery_address: unknown; customer_id: string;
  };
  customer: { display_name: string; legal_name: string | null; tax_id: string | null; email: string | null; phone: string | null; customer_number: string } | null;
  contact: { first_name: string; last_name: string; email: string | null; phone: string | null } | null;
  billing: string | null;
  items: { description: string; quantity: number; days: number; unit_price: number; discount: number; tax_rate_percent: number; net: number; total: number; is_optional: boolean; notes: string | null }[];
}

export function QuotationPdf({ data }: { data: QuotationData }) {
  const { q, customer, contact, company } = data;
  const billable = data.items.filter((i) => !i.is_optional);
  const optional = data.items.filter((i) => i.is_optional);
  const toRow = (i: QuotationData["items"][number]) => ({
    description: `${i.description}${i.days > 1 ? ` — ${i.days} jour(s)` : ""}${i.notes ? `\n${i.notes}` : ""}`,
    quantity: qty(i.quantity), unitPrice: m(i.unit_price), discount: Number(i.discount) > 0 ? m(i.discount) : "", tax: `${Number(i.tax_rate_percent)} %`, total: m(i.net),
  });
  return (
    <BrandedDocument
      title={`Devis ${q.quotation_number}`}
      company={company}
      docTitle="Devis / Quotation"
      docNumber={`${q.quotation_number}${q.version > 1 ? ` · v${q.version}` : ""}`}
      meta={[
        { label: "Date", value: formatTunisDate(new Date()) },
        { label: "Valid until", value: q.valid_until ? formatTunisDate(q.valid_until) : "—" },
        { label: "Customer no.", value: customer?.customer_number ?? "—" },
      ]}
    >
      <View style={[styles.row, { justifyContent: "space-between", marginBottom: 14 }]}>
        <View style={[styles.box, { width: "48%" }]}>
          <Text style={styles.eyebrow}>Customer</Text>
          <Text style={styles.bold}>{customer?.legal_name ?? customer?.display_name ?? "—"}</Text>
          {data.billing ? <Text>{data.billing}</Text> : null}
          {customer?.tax_id ? <Text>MF: {customer.tax_id}</Text> : null}
          {contact ? <Text>Attn: {contact.first_name} {contact.last_name}</Text> : null}
          {contact?.email ?? customer?.email ? <Text>{contact?.email ?? customer?.email}</Text> : null}
          {contact?.phone ?? customer?.phone ? <Text>{contact?.phone ?? customer?.phone}</Text> : null}
        </View>
        <View style={[styles.box, { width: "48%" }]}>
          <Text style={styles.eyebrow}>Rental period</Text>
          <Text style={styles.bold}>{formatTunis(q.starts_at)} → {formatTunis(q.ends_at)}</Text>
          <Text style={[styles.eyebrow, { marginTop: 6 }]}>Delivery</Text>
          <Text>{q.delivery_required ? formatAddress(q.delivery_address) ?? "Delivery requested — address to confirm" : "Customer pickup at our warehouse"}</Text>
        </View>
      </View>

      <LinesTable rows={billable.map(toRow)} currency={q.currency} />
      <Totals
        currency={q.currency}
        rows={[
          { label: "Subtotal", value: m(q.subtotal) },
          ...(Number(q.discount_total) > 0 ? [{ label: "Discount", value: `-${m(q.discount_total)}` }] : []),
          { label: "Net (HT)", value: m(q.net_total) },
          { label: "VAT", value: m(q.tax_total) },
        ]}
        grand={{ label: "Total TTC", value: m(q.total) }}
      />

      {optional.length ? (
        <View style={{ marginTop: 14 }} wrap={false}>
          <Text style={styles.h2}>Optional items (not included in the total)</Text>
          <LinesTable rows={optional.map(toRow)} currency={q.currency} />
        </View>
      ) : null}

      <View style={[styles.box, { marginTop: 16, borderColor: colors.champagne }]} wrap={false}>
        <Text style={styles.eyebrow}>Security deposit</Text>
        <Text style={styles.bold}>{Number(q.deposit_amount) > 0 ? `${m(q.deposit_amount)} ${q.currency} — refundable after inspection of the returned equipment` : "No deposit required"}</Text>
      </View>

      {q.payment_terms ? (<View style={{ marginTop: 10 }}><Text style={styles.h2}>Payment terms</Text><Text>{q.payment_terms}</Text></View>) : null}
      {q.notes ? (<View style={{ marginTop: 6 }}><Text style={styles.h2}>Notes</Text><Text>{q.notes}</Text></View>) : null}
      {q.terms_and_conditions ? (<View style={{ marginTop: 6 }}><Text style={styles.h2}>Terms and conditions</Text><Text style={{ fontSize: 8, color: colors.muted }}>{q.terms_and_conditions}</Text></View>) : null}

      <View style={[styles.row, { marginTop: 24, justifyContent: "space-between" }]} wrap={false}>
        <View style={{ width: "45%" }}><Text style={styles.eyebrow}>For {company.name}</Text><View style={{ height: 40 }} /></View>
        <View style={{ width: "45%" }}><Text style={styles.eyebrow}>Accepted by the customer (name, date, signature)</Text><View style={{ height: 40, borderBottomWidth: 0.5, borderBottomColor: colors.line }} /></View>
      </View>
    </BrandedDocument>
  );
}

export async function loadQuotationData(db: Db, id: string): Promise<QuotationData> {
  const { data: q, error } = await db.from("rental_quotations").select("*").eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!q) throw errors.notFound("Quotation", id);
  const [items, customer, contact, address, company] = await Promise.all([
    db.from("rental_quotation_items").select("description,quantity,days,unit_price,discount,tax_rate_percent,net,total,is_optional,notes").eq("quotation_id", id).order("sort_order"),
    db.from("customers").select("display_name,legal_name,tax_id,email,phone,customer_number").eq("id", q.customer_id).maybeSingle(),
    q.contact_id
      ? db.from("customer_contacts").select("first_name,last_name,email,phone").eq("id", q.contact_id).maybeSingle()
      : db.from("customer_contacts").select("first_name,last_name,email,phone").eq("customer_id", q.customer_id).eq("is_primary", true).limit(1).maybeSingle(),
    db.from("customer_addresses").select("line1,line2,city,postal_code,country,is_billing,is_default").eq("customer_id", q.customer_id).order("is_billing", { ascending: false }).order("is_default", { ascending: false }).limit(1).maybeSingle(),
    companyIdentity(db),
  ]);
  const a = address.data;
  return {
    company, q: q as QuotationData["q"], customer: customer.data ?? null, contact: contact.data ?? null,
    billing: a ? formatAddress({ line1: a.line1, line2: a.line2 ?? undefined, city: a.city, postalCode: a.postal_code ?? undefined, country: a.country }) : null,
    items: (items.data ?? []) as QuotationData["items"],
  };
}

/** Render, store and link the QUOTATION PDF (`rental_quotations.document_id`). */
export async function generateQuotationPdf(db: Db, id: string): Promise<StoredDocument> {
  const data = await loadQuotationData(db, id);
  const doc = await renderAndStore(db, <QuotationPdf data={data} />, {
    kind: "QUOTATION", title: `Quotation ${data.q.quotation_number}`, entityType: "rental_quotation", entityId: id, number: data.q.quotation_number, customerId: data.q.customer_id,
    metadata: { version: data.q.version, status: data.q.status, total: data.q.total },
  });
  await linkDocument(db, "rental_quotations", "document_id", id, doc.id);
  return doc;
}

/* ───────────────────────── PICK LIST ───────────────────────── */

export interface PickListJson {
  order: { id: string; number: string; customer: string; startsAt: string; endsAt: string; warehouse: string; status: string; deliveryRequired: boolean; deliveryAddress: unknown };
  lines: {
    lineId: string; equipmentId: string; sku: string; name: string; trackingType: "BULK" | "SERIALIZED"; quantity: number; reservedQuantity: number; dispatchedQuantity: number; returnedQuantity: number;
    reservations: { id: string; quantity: number; status: string; assetId: string | null; assetTag: string | null; allocated: number }[];
    availableAssets: { id: string; assetTag: string; location: string | null }[];
    onHand: number | null;
  }[];
  checkout: { id: string; checkout_number: string; status: string } | null;
}

export function PickListPdf({ company, pl, delivery }: { company: Company; pl: PickListJson; delivery: { scheduled: string | null; contact: string | null } }) {
  const o = pl.order;
  return (
    <BrandedDocument
      title={`Pick list ${o.number}`}
      company={company}
      docTitle="Pick list"
      docNumber={o.number}
      meta={[
        { label: "Warehouse", value: o.warehouse },
        { label: "Checkout", value: pl.checkout?.checkout_number ?? "—" },
        { label: "Printed", value: formatTunis(new Date()) },
      ]}
    >
      <View style={[styles.row, { justifyContent: "space-between", marginBottom: 14 }]}>
        <View style={[styles.box, { width: "48%" }]}>
          <Text style={styles.eyebrow}>Customer</Text>
          <Text style={styles.bold}>{o.customer}</Text>
          <Text style={[styles.eyebrow, { marginTop: 6 }]}>Period</Text>
          <Text>{formatTunis(o.startsAt)} → {formatTunis(o.endsAt)}</Text>
        </View>
        <View style={[styles.box, { width: "48%" }]}>
          <Text style={styles.eyebrow}>Delivery</Text>
          <Text style={styles.bold}>{o.deliveryRequired ? "Delivery by Wii Event" : "Customer pickup"}</Text>
          {o.deliveryRequired ? <Text>{formatAddress(o.deliveryAddress) ?? "Address to confirm"}</Text> : null}
          {delivery.scheduled ? <Text>Planned: {delivery.scheduled}</Text> : null}
          {delivery.contact ? <Text>Contact: {delivery.contact}</Text> : null}
        </View>
      </View>

      <View style={styles.tableHead}>
        <Text style={[styles.th, { width: "6%" }]}>✓</Text>
        <Text style={[styles.th, { width: "16%" }]}>SKU</Text>
        <Text style={[styles.th, { width: "38%" }]}>Item</Text>
        <Text style={[styles.th, { width: "10%" }, styles.right]}>Qty</Text>
        <Text style={[styles.th, { width: "10%" }, styles.right]}>On hand</Text>
        <Text style={[styles.th, { width: "20%" }]}>Picked</Text>
      </View>
      {pl.lines.map((l) => {
        const assigned = l.reservations.map((r) => r.assetTag).filter(Boolean) as string[];
        const suggestions = l.availableAssets.slice(0, Math.max(0, l.quantity - assigned.length)).map((a) => `${a.assetTag}${a.location ? ` (${a.location})` : ""}`);
        return (
          <View key={l.lineId} style={[styles.tableRow, { flexDirection: "column" }]} wrap={false}>
            <View style={styles.row}>
              <View style={{ width: "6%" }}><View style={{ width: 9, height: 9, borderWidth: 1, borderColor: colors.ink }} /></View>
              <Text style={{ width: "16%", fontFamily: "Courier" }}>{l.sku}</Text>
              <Text style={[{ width: "38%" }, styles.bold]}>{l.name}</Text>
              <Text style={[{ width: "10%" }, styles.right, styles.bold]}>{qty(l.quantity)}</Text>
              <Text style={[{ width: "10%" }, styles.right]}>{l.onHand ?? 0}</Text>
              <Text style={{ width: "20%", color: colors.muted }}>____ / {qty(l.quantity)}</Text>
            </View>
            {l.trackingType === "SERIALIZED" ? (
              <View style={{ marginLeft: "6%", marginTop: 3 }}>
                {assigned.length ? <Text style={{ fontSize: 8 }}>Assigned: {assigned.join(", ")}</Text> : null}
                {suggestions.length ? <Text style={{ fontSize: 8, color: colors.muted }}>Free assets: {suggestions.join(", ")}</Text> : null}
                <View style={[styles.row, { flexWrap: "wrap", marginTop: 3 }]}>
                  {Array.from({ length: Math.min(Number(l.quantity), 40) }).map((_, i) => (
                    <View key={i} style={[styles.row, { width: "25%", marginBottom: 3, alignItems: "center" }]}>
                      <View style={{ width: 8, height: 8, borderWidth: 0.8, borderColor: colors.ink, marginRight: 4 }} />
                      <Text style={{ fontSize: 8, color: colors.muted }}>Tag ________</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        );
      })}

      <View style={[styles.row, { marginTop: 28, justifyContent: "space-between" }]} wrap={false}>
        <View style={{ width: "30%" }}><Text style={styles.eyebrow}>Picked by</Text><View style={{ height: 30, borderBottomWidth: 0.5, borderBottomColor: colors.line }} /></View>
        <View style={{ width: "30%" }}><Text style={styles.eyebrow}>Checked by</Text><View style={{ height: 30, borderBottomWidth: 0.5, borderBottomColor: colors.line }} /></View>
        <View style={{ width: "30%" }}><Text style={styles.eyebrow}>Received by (customer)</Text><View style={{ height: 30, borderBottomWidth: 0.5, borderBottomColor: colors.line }} /></View>
      </View>
      <Text style={{ marginTop: 10, fontSize: 7.5, color: colors.muted }}>Status at print time: {humanize(o.status)}</Text>
    </BrandedDocument>
  );
}

/** Render, store and link the PICK_LIST PDF (`rental_orders.pick_list_document_id`). */
export async function generatePickListPdf(db: Db, orderId: string): Promise<StoredDocument> {
  const { data, error } = await db.rpc("rental_pick_list", { p_order_id: orderId });
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Rental order", orderId);
  const pl = data as unknown as PickListJson;
  const [{ data: order }, { data: deliveries }, company] = await Promise.all([
    db.from("rental_orders").select("customer_id").eq("id", orderId).maybeSingle(),
    db.from("deliveries").select("scheduled_window,contact_name,contact_phone").eq("rental_order_id", orderId).neq("status", "CANCELLED").order("created_at").limit(1),
    companyIdentity(db),
  ]);
  const d = deliveries?.[0];
  const window = d ? String(d.scheduled_window ?? "") : "";
  const start = window.replace(/^[[(]"?/, "").split(",")[0]?.replace(/"$/, "");
  const doc = await renderAndStore(db, <PickListPdf company={company} pl={pl} delivery={{ scheduled: start ? formatTunis(new Date(start.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"))) : null, contact: d ? [d.contact_name, d.contact_phone].filter(Boolean).join(" · ") || null : null }} />, {
    kind: "PICK_LIST", title: `Pick list ${pl.order.number}`, entityType: "rental_order", entityId: orderId, number: pl.order.number, customerId: order?.customer_id ?? undefined,
  });
  await linkDocument(db, "rental_orders", "pick_list_document_id", orderId, doc.id);
  return doc;
}

/**
 * Store the document pointer on the entity. Uses the service client when available because
 * warehouse staff generate pick lists without rental.orders.write (the route already authorised them).
 */
async function linkDocument(db: Db, table: "rental_quotations" | "rental_orders", column: "document_id" | "pick_list_document_id", id: string, documentId: string) {
  const client = hasServiceRole() ? supabaseService() : db;
  const patch = { [column]: documentId } as never;
  const { error } = await client.from(table).update(patch).eq("id", id);
  if (error) throw errors.internal(error.message);
}

registerGenerator("QUOTATION", generateQuotationPdf);
registerGenerator("PICK_LIST", generatePickListPdf);
