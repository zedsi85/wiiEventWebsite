import "server-only";
import { Text, View } from "@react-pdf/renderer";
import type { TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { formatMoney } from "@wiievent/shared/money";
import { formatTunis, formatTunisDate } from "@wiievent/shared/dates";
import { humanize } from "@wiievent/shared/enums";
import { BrandedDocument, LinesTable, Totals, colors, styles, type Company, type LineRow } from "@/server/pdf/base";
import { companyIdentity, registerGenerator } from "@/server/pdf/generate";
import { renderAndStore } from "@/server/pdf/storage";

/** Amount without currency suffix (the tables print the currency in their headers). */
const amt = (v: number | string | null | undefined, currency: string) => formatMoney(v ?? 0, currency).replace(/\s*[A-Z]{3}$/, "").trim();
const qty = (v: number | string) => String(Number(v)).replace(".", ",");

export interface ProposalPdfData {
  company: Company;
  number: string;
  version: number;
  status: string;
  title: string;
  currency: string;
  issuedAt: string | null;
  validUntil: string | null;
  summary: string | null;
  paymentTerms: string | null;
  terms: string | null;
  customer: { name: string; email: string | null; phone: string | null };
  event: { title: string; startsAt: string | null; endsAt: string | null; venue: string | null; city: string | null; attendees: number | null };
  sections: { title: string; description: string | null; rows: LineRow[] }[];
  options: LineRow[];
  totals: { subtotal: number; discount: number; net: number; tax: number; total: number };
}

/** Customer-facing proposal: prices only — never costs or margins. */
export function ProposalPdf({ d }: { d: ProposalPdfData }) {
  const meta = [
    { label: "Version", value: `v${d.version}${d.status === "DRAFT" ? " (draft)" : ""}` },
    { label: "Date", value: formatTunisDate(d.issuedAt ?? new Date()) },
    { label: "Valid until", value: d.validUntil ? formatTunisDate(d.validUntil) : "—" },
  ];
  const cols: (keyof LineRow)[] = ["description", "quantity", "unitPrice", "discount", "total"];
  return (
    <BrandedDocument title={`Proposal ${d.number}`} company={d.company} docTitle="Proposal" docNumber={d.number} meta={meta}>
      {d.status === "DRAFT" ? <Text style={[styles.eyebrow, { color: colors.voltage, marginBottom: 8 }]}>Draft — not yet issued</Text> : null}
      <View style={[styles.row, { justifyContent: "space-between", marginBottom: 12 }]}>
        <View style={[styles.box, { width: "48%" }]}>
          <Text style={styles.eyebrow}>Prepared for</Text>
          <Text style={styles.bold}>{d.customer.name}</Text>
          {d.customer.email ? <Text>{d.customer.email}</Text> : null}
          {d.customer.phone ? <Text>{d.customer.phone}</Text> : null}
        </View>
        <View style={[styles.box, { width: "48%" }]}>
          <Text style={styles.eyebrow}>Event</Text>
          <Text style={styles.bold}>{d.event.title}</Text>
          {d.event.startsAt ? <Text>{formatTunis(d.event.startsAt)}{d.event.endsAt ? ` → ${formatTunis(d.event.endsAt)}` : ""}</Text> : null}
          {d.event.venue || d.event.city ? <Text>{[d.event.venue, d.event.city].filter(Boolean).join(", ")}</Text> : null}
          {d.event.attendees ? <Text>{d.event.attendees} guests</Text> : null}
        </View>
      </View>

      <Text style={[styles.h2, { marginTop: 0 }]}>{d.title}</Text>
      {d.summary ? <Text style={{ marginBottom: 8 }}>{d.summary}</Text> : null}

      {d.sections.map((s, i) => (
        <View key={i} style={{ marginBottom: 10 }} wrap>
          <Text style={styles.h2}>{s.title}</Text>
          {s.description ? <Text style={[styles.muted, { marginBottom: 4 }]}>{s.description}</Text> : null}
          <LinesTable rows={s.rows} currency={d.currency} columns={cols} />
        </View>
      ))}

      <Totals
        currency={d.currency}
        rows={[
          { label: "Subtotal", value: amt(d.totals.subtotal, d.currency) },
          ...(d.totals.discount > 0 ? [{ label: "Discount", value: `−${amt(d.totals.discount, d.currency)}` }] : []),
          { label: "Total excl. VAT", value: amt(d.totals.net, d.currency) },
          { label: "VAT", value: amt(d.totals.tax, d.currency) },
        ]}
        grand={{ label: "Total incl. VAT", value: amt(d.totals.total, d.currency) }}
      />

      {d.options.length ? (
        <View style={{ marginTop: 14 }} wrap={false}>
          <Text style={styles.h2}>Options (not included in the total)</Text>
          <LinesTable rows={d.options} currency={d.currency} columns={cols} />
        </View>
      ) : null}

      <View style={{ marginTop: 16 }} wrap={false}>
        <Text style={styles.h2}>Validity & payment</Text>
        <Text>This proposal is valid until {d.validUntil ? formatTunisDate(d.validUntil) : "further notice"}. Prices in {d.currency}.</Text>
        {d.paymentTerms ? <Text style={{ marginTop: 3 }}>{d.paymentTerms}</Text> : null}
      </View>

      {d.terms ? (
        <View style={{ marginTop: 10 }}>
          <Text style={styles.h2}>Terms & conditions</Text>
          <Text style={{ fontSize: 8, color: colors.muted }}>{d.terms}</Text>
        </View>
      ) : null}

      <View style={[styles.box, { marginTop: 18 }]} wrap={false}>
        <Text style={styles.eyebrow}>Acceptance</Text>
        <Text style={{ marginTop: 4 }}>
          Approval is recorded only upon a signed copy, written confirmation or purchase order. Receiving or opening this document does not constitute acceptance.
        </Text>
        <View style={[styles.row, { justifyContent: "space-between", marginTop: 18 }]}>
          <View style={{ width: "30%" }}><Text style={styles.eyebrow}>Name</Text><View style={{ borderBottomWidth: 0.5, borderBottomColor: colors.line, height: 22 }} /></View>
          <View style={{ width: "30%" }}><Text style={styles.eyebrow}>Date</Text><View style={{ borderBottomWidth: 0.5, borderBottomColor: colors.line, height: 22 }} /></View>
          <View style={{ width: "30%" }}><Text style={styles.eyebrow}>Signature & stamp</Text><View style={{ borderBottomWidth: 0.5, borderBottomColor: colors.line, height: 22 }} /></View>
        </View>
      </View>
    </BrandedDocument>
  );
}

interface ItemRow {
  section_id: string | null; description: string; quantity: number; duration: number; unit: string; unit_price: number; discount_percent: number; discount: number; net: number; is_optional: boolean; sort_order: number;
}

export function itemToLine(it: ItemRow, currency: string): LineRow {
  const q = Number(it.duration) === 1 ? `${qty(it.quantity)} ${it.unit}` : `${qty(it.quantity)} × ${qty(it.duration)} ${it.unit}`;
  return {
    description: it.description,
    quantity: q,
    unitPrice: amt(it.unit_price, currency),
    discount: Number(it.discount) > 0 ? (Number(it.discount_percent) > 0 ? `${Number(it.discount_percent)} %` : amt(it.discount, currency)) : "",
    total: amt(it.net, currency),
  };
}

export async function loadProposalPdfData(db: TypedSupabaseClient, versionId: string): Promise<ProposalPdfData & { proposalId: string; customerId: string }> {
  const { data: v } = await db.from("event_proposal_versions").select("*").eq("id", versionId).maybeSingle();
  if (!v) throw errors.notFound("Proposal version", versionId);
  const { data: pr } = await db.from("event_proposals")
    .select("*,customer:customers(id,display_name,email,phone),project:event_projects(title,starts_at,ends_at,venue_name,city,expected_attendees)")
    .eq("id", v.proposal_id).maybeSingle();
  if (!pr) throw errors.notFound("Proposal", v.proposal_id);
  const [{ data: sections }, { data: items }, company] = await Promise.all([
    db.from("event_proposal_sections").select("id,title,description,sort_order").eq("version_id", v.id).order("sort_order"),
    db.from("event_proposal_items").select("section_id,description,quantity,duration,unit,unit_price,discount_percent,discount,net,is_optional,sort_order").eq("version_id", v.id).order("sort_order"),
    companyIdentity(db),
  ]);
  const all = (items ?? []) as ItemRow[];
  const included = all.filter((i) => !i.is_optional);
  const groups = (sections ?? []).map((s) => ({ title: s.title, description: s.description, rows: included.filter((i) => i.section_id === s.id).map((i) => itemToLine(i, pr.currency)) }));
  const loose = included.filter((i) => !i.section_id || !(sections ?? []).some((s) => s.id === i.section_id));
  if (loose.length) groups.push({ title: groups.length ? "Other services" : "Services", description: null, rows: loose.map((i) => itemToLine(i, pr.currency)) });
  const customer = pr.customer as { id: string; display_name: string; email: string | null; phone: string | null } | null;
  const project = pr.project as { title: string; starts_at: string | null; ends_at: string | null; venue_name: string | null; city: string | null; expected_attendees: number | null } | null;
  return {
    proposalId: pr.id, customerId: pr.customer_id, company, number: pr.proposal_number, version: v.version_number, status: v.status, title: pr.title, currency: pr.currency,
    issuedAt: v.issued_at, validUntil: pr.valid_until, summary: v.summary, paymentTerms: pr.payment_terms, terms: pr.terms_and_conditions,
    customer: { name: customer?.display_name ?? "—", email: customer?.email ? String(customer.email) : null, phone: customer?.phone ?? null },
    event: { title: project?.title ?? pr.title, startsAt: project?.starts_at ?? null, endsAt: project?.ends_at ?? null, venue: project?.venue_name ?? null, city: project?.city ?? null, attendees: project?.expected_attendees ?? null },
    sections: groups.filter((g) => g.rows.length),
    options: all.filter((i) => i.is_optional).map((i) => itemToLine(i, pr.currency)),
    totals: { subtotal: Number(v.subtotal), discount: Number(v.discount_total), net: Number(v.net_total), tax: Number(v.tax_total), total: Number(v.total) },
  };
}

/** PROPOSAL generator: entity = proposal version (one stored document per version). */
registerGenerator("PROPOSAL", async (db, versionId) => {
  const d = await loadProposalPdfData(db, versionId);
  return renderAndStore(db, <ProposalPdf d={d} />, {
    kind: "PROPOSAL", title: `Proposal ${d.number} v${d.version} — ${d.title}`, entityType: "event_proposal_version", entityId: versionId,
    number: `${d.number}-v${d.version}`, customerId: d.customerId, metadata: { proposalId: d.proposalId, version: d.version, status: d.status, label: humanize(d.status) },
  });
});
