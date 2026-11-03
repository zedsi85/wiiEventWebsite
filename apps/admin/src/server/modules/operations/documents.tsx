import "server-only";
import { Text, View } from "@react-pdf/renderer";
import { errors } from "@wiievent/shared/errors";
import { toMoneyString } from "@wiievent/shared/money";
import { formatTunis, formatTunisDate } from "@wiievent/shared/dates";
import { humanize } from "@wiievent/shared/enums";
import { BrandedDocument, LinesTable, Totals, colors, styles } from "@/server/pdf/base";
import { companyIdentity, registerGenerator } from "@/server/pdf/generate";
import { renderAndStore } from "@/server/pdf/storage";
import { formatAddress, parseRange } from "./helpers";
import type { Db } from "./common";

const qty = (v: number | string) => {
  const n = Number(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};

function Block({ label, lines, width = "48%" }: { label: string; lines: (string | null | undefined)[]; width?: string }) {
  const shown = lines.filter((l): l is string => Boolean(l && l.trim()));
  return (
    <View style={[styles.box, { width }]}>
      <Text style={styles.eyebrow}>{label}</Text>
      {shown.length ? shown.map((l, i) => <Text key={i} style={i === 0 ? styles.bold : undefined}>{l}</Text>) : <Text style={styles.muted}>—</Text>}
    </View>
  );
}

/* ───────────────────────── PURCHASE_ORDER ───────────────────────── */

async function purchaseOrderPdf(db: Db, id: string) {
  const { data: po, error } = await db.from("purchase_orders")
    .select("*,supplier:suppliers(name,legal_name,supplier_number,tax_id,email,phone,address),project:event_projects(project_number,title,venue_name),order:rental_orders(order_number),purchase_order_items(*)")
    .eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!po) throw errors.notFound("Purchase order", id);
  const company = await companyIdentity(db);
  const cur = po.currency;
  const items = [...po.purchase_order_items].sort((a, b) => a.sort_order - b.sort_order);
  const sup = po.supplier;
  const ref = po.project ? `${po.project.project_number} · ${po.project.title}` : po.order ? po.order.order_number : null;
  const element = (
    <BrandedDocument
      title={`Purchase order ${po.po_number}`}
      company={company}
      docTitle="Bon de commande"
      docNumber={po.po_number}
      meta={[
        { label: "Date", value: formatTunisDate(po.sent_at ?? po.created_at) },
        { label: "Status", value: humanize(po.status) },
        ...(ref ? [{ label: "Reference", value: ref }] : []),
        ...(po.expected_delivery_at ? [{ label: "Delivery", value: formatTunis(po.expected_delivery_at) }] : []),
      ]}
    >
      <View style={[styles.row, { justifyContent: "space-between", marginBottom: 14 }]}>
        <Block label="Supplier" lines={[sup?.legal_name ?? sup?.name, sup?.supplier_number, formatAddress(sup?.address), sup?.tax_id ? `MF: ${sup.tax_id}` : null, sup?.email, sup?.phone]} />
        <Block label="Deliver to" lines={[po.project?.venue_name ?? company.name, formatAddress(po.delivery_address) || company.address, po.expected_delivery_at ? `Expected ${formatTunis(po.expected_delivery_at)}` : null]} />
      </View>
      <LinesTable
        currency={cur}
        columns={["description", "quantity", "unit", "unitPrice", "discount", "tax", "total"]}
        rows={items.map((it) => ({
          description: it.description,
          quantity: qty(it.quantity),
          unit: it.unit,
          unitPrice: toMoneyString(it.unit_cost, cur),
          discount: Number(it.discount) > 0 ? toMoneyString(it.discount, cur) : "",
          tax: `${Number(it.tax_rate_percent)} %`,
          total: toMoneyString(it.total, cur),
        }))}
      />
      <Totals
        currency={cur}
        rows={[
          { label: "Subtotal", value: toMoneyString(po.subtotal, cur) },
          ...(Number(po.discount_total) > 0 ? [{ label: "Discount", value: `-${toMoneyString(po.discount_total, cur)}` }] : []),
          { label: "Net (HT)", value: toMoneyString(po.net_total, cur) },
          { label: "VAT", value: toMoneyString(po.tax_total, cur) },
        ]}
        grand={{ label: "Total TTC", value: toMoneyString(po.total, cur) }}
      />
      {po.payment_terms || po.notes ? (
        <View style={{ marginTop: 18 }}>
          <Text style={styles.h2}>Terms</Text>
          {po.payment_terms ? <Text>Payment terms: {po.payment_terms}</Text> : null}
          {po.notes ? <Text style={{ marginTop: 4 }}>{po.notes}</Text> : null}
        </View>
      ) : null}
      <Text style={[styles.muted, { marginTop: 14, fontSize: 8 }]}>Please quote {po.po_number} on your delivery note and invoice. Goods and services are accepted only against this purchase order.</Text>
      <View style={[styles.row, { justifyContent: "space-between", marginTop: 24 }]} wrap={false}>
        <View style={[styles.box, { width: "48%", height: 70 }]}><Text style={styles.eyebrow}>For {company.name}</Text></View>
        <View style={[styles.box, { width: "48%", height: 70 }]}><Text style={styles.eyebrow}>Supplier acknowledgement</Text></View>
      </View>
    </BrandedDocument>
  );
  const stored = await renderAndStore(db, element, { kind: "PURCHASE_ORDER", title: `Purchase order ${po.po_number}`, entityType: "purchase_order", entityId: po.id, number: po.po_number, metadata: { supplierId: po.supplier_id, total: po.total } });
  await db.from("purchase_orders").update({ document_id: stored.id }).eq("id", po.id);
  return stored;
}

/* ───────────────────────── DELIVERY_NOTE ───────────────────────── */

async function deliveryNotePdf(db: Db, id: string) {
  const { data: d, error } = await db.from("deliveries")
    .select("*,vehicle:vehicles(code,name,plate_number),driver:drivers(staff_id,phone,license_number),warehouse:warehouses(name),project:event_projects(project_number,title,venue_name,customer_id,customer:customers(display_name,phone)),order:rental_orders(order_number,customer_id,customer:customers(display_name,phone)),delivery_items(*,equipment:equipment(name,sku),asset:inventory_assets(asset_tag))")
    .eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!d) throw errors.notFound("Delivery", id);
  const company = await companyIdentity(db);
  let driverName: string | null = null;
  if (d.driver?.staff_id) {
    const { data: s } = await db.from("staff_directory").select("display_name").eq("id", d.driver.staff_id).maybeSingle();
    driverName = s?.display_name ?? null;
  }
  const customer = d.order?.customer ?? d.project?.customer ?? null;
  const customerId = d.order?.customer_id ?? d.project?.customer_id ?? undefined;
  const window = parseRange(d.scheduled_window);
  const ref = d.order ? d.order.order_number : d.project ? `${d.project.project_number} · ${d.project.title}` : null;
  const items = [...d.delivery_items].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const docTitle = d.kind === "PICKUP" ? "Bon d'enlèvement" : "Bon de livraison";
  const element = (
    <BrandedDocument
      title={`Delivery note ${d.delivery_number}`}
      company={company}
      docTitle={docTitle}
      docNumber={d.delivery_number}
      meta={[
        { label: "Kind", value: humanize(d.kind) },
        ...(window ? [{ label: "Window", value: `${formatTunis(window.start)} → ${formatTunis(window.end, "HH:mm")}` }] : []),
        ...(ref ? [{ label: "Reference", value: ref }] : []),
        { label: "Status", value: humanize(d.status) },
      ]}
    >
      <View style={[styles.row, { justifyContent: "space-between", marginBottom: 14 }]}>
        <Block label="Customer / venue" lines={[customer?.display_name, d.project?.venue_name, formatAddress(d.address), d.contact_name ? `Contact: ${d.contact_name}` : null, d.contact_phone ?? customer?.phone]} />
        <Block label="Transport" lines={[d.vehicle ? `${d.vehicle.code} · ${d.vehicle.name}` : "Vehicle not assigned", d.vehicle?.plate_number ? `Plate ${d.vehicle.plate_number}` : null, driverName ? `Driver: ${driverName}` : null, d.driver?.phone, d.warehouse?.name ? `From ${d.warehouse.name}` : null]} />
      </View>
      <View>
        <View style={styles.tableHead}>
          <Text style={[styles.th, { width: "8%" }]}>#</Text>
          <Text style={[styles.th, { width: "44%" }]}>Item</Text>
          <Text style={[styles.th, { width: "18%" }]}>SKU</Text>
          <Text style={[styles.th, { width: "18%" }]}>Asset tag</Text>
          <Text style={[styles.th, styles.right, { width: "12%" }]}>Qty</Text>
        </View>
        {items.map((it, i) => (
          <View key={it.id} style={styles.tableRow} wrap={false}>
            <Text style={{ width: "8%" }}>{i + 1}</Text>
            <Text style={{ width: "44%" }}>{it.equipment?.name ?? "Equipment"}{it.notes ? ` — ${it.notes}` : ""}</Text>
            <Text style={{ width: "18%", fontFamily: "Courier" }}>{it.equipment?.sku ?? ""}</Text>
            <Text style={{ width: "18%", fontFamily: "Courier" }}>{it.asset?.asset_tag ?? ""}</Text>
            <Text style={[styles.right, { width: "12%" }]}>{it.quantity}</Text>
          </View>
        ))}
        {items.length === 0 ? <Text style={[styles.muted, { padding: 6 }]}>No items listed.</Text> : null}
        <View style={[styles.row, { justifyContent: "flex-end", marginTop: 6 }]}>
          <Text style={styles.bold}>Total pieces: {items.reduce((s, it) => s + it.quantity, 0)}</Text>
        </View>
      </View>
      {d.notes ? (<View style={{ marginTop: 12 }}><Text style={styles.h2}>Notes</Text><Text>{d.notes}</Text></View>) : null}
      <Text style={[styles.muted, { marginTop: 14, fontSize: 8 }]}>The customer confirms receipt of the items above in good condition, unless reserves are written below.</Text>
      <View style={[styles.row, { justifyContent: "space-between", marginTop: 12 }]} wrap={false}>
        <View style={[styles.box, { width: "48%", height: 90 }]}>
          <Text style={styles.eyebrow}>Delivered by (name, signature)</Text>
          {driverName ? <Text style={{ marginTop: 4 }}>{driverName}</Text> : null}
        </View>
        <View style={[styles.box, { width: "48%", height: 90, borderColor: colors.ink }]}>
          <Text style={styles.eyebrow}>Received by (name, date, signature, reserves)</Text>
        </View>
      </View>
    </BrandedDocument>
  );
  return renderAndStore(db, element, { kind: "DELIVERY_NOTE", title: `Delivery note ${d.delivery_number}`, entityType: "delivery", entityId: d.id, number: d.delivery_number, customerId, metadata: { kind: d.kind } });
}

registerGenerator("PURCHASE_ORDER", (db, id) => purchaseOrderPdf(db, id));
registerGenerator("DELIVERY_NOTE", (db, id) => deliveryNotePdf(db, id));
