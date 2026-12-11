import Link from "next/link";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { getQuotation, listTaxRates } from "@/server/modules/rental/service";
import { formatAddress, tunisDay } from "@/components/rental/utils";
import { date, dateTime, money } from "@/lib/format";
import { EditHeaderButton, InternalNotes, LinesEditor, QuotationActions, type QuotationLine } from "./quotation-editor";

export const dynamic = "force-dynamic";

export default async function QuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("rental.quotations.read");
  const [q, taxRates] = await Promise.all([getQuotation(db, id), listTaxRates(db)]);
  const canWrite = hasPermission(actor, "rental.quotations.write");
  const canSend = hasPermission(actor, "rental.quotations.send");
  // Whoever writes quotations turns an accepted one into an order; the rental manager confirms it.
  const canOrder = hasPermission(actor, "rental.orders.write") || canWrite;
  // Valid until the end of valid_until (Tunis date): afterwards it can only be revised.
  const validityEnded = q.status === "SENT" && Boolean(q.valid_until) && q.valid_until! < tunisDay(new Date().toISOString());
  const isDraft = q.status === "DRAFT";
  const customer = q.customer as { id: string; display_name: string; customer_number: string; email: string | null; phone: string | null } | null;
  const request = q.request as { id: string; request_number: string; contact_name: string; contact_email: string | null } | null;
  const contact = q.contacts.find((c) => c.id === q.contact_id) ?? null;
  const primary = contact ?? q.contacts.find((c) => c.is_primary) ?? null;
  const defaultEmail = primary?.email ?? customer?.email ?? request?.contact_email ?? "";

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Quotations", href: "/rental/quotations" }, { label: q.quotation_number }]}
        eyebrow={`Version ${q.version}${request ? ` · from ${request.request_number}` : ""}`}
        title={q.quotation_number}
        meta={<><Badge tone={statusTone(q.status)}>{humanize(q.status)}</Badge>{validityEnded ? <Badge tone="danger">Validity ended {date(q.valid_until)}</Badge> : null}{customer ? <Badge tone="neutral">{customer.display_name}</Badge> : null}</>}
        actions={<QuotationActions q={{ id: q.id, status: q.status, number: q.quotation_number, convertedOrderId: q.converted_order_id, defaultEmail, contactName: primary ? `${primary.first_name} ${primary.last_name}`.trim() : request?.contact_name ?? "", validityEnded }} perms={{ canWrite, canSend, canOrder }} />}
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Header" actions={canWrite && isDraft ? <EditHeaderButton q={{
              id: q.id, startsAt: q.starts_at, endsAt: q.ends_at, depositAmount: String(q.deposit_amount), validUntil: q.valid_until, paymentTerms: q.payment_terms, termsAndConditions: q.terms_and_conditions,
              notes: q.notes, deliveryRequired: q.delivery_required, deliveryAddress: (q.delivery_address ?? null) as Record<string, string> | null, contactId: q.contact_id,
            }} contacts={q.contacts.map((c) => ({ id: c.id, label: `${c.first_name} ${c.last_name}`.trim() + (c.email ? ` · ${c.email}` : "") }))} /> : null} />
            <PanelBody>
              <DescriptionList columns={3} items={[
                { label: "Customer", value: customer ? <Link className="text-voltage-600 hover:underline" href={`/customers/${customer.id}`}>{customer.display_name}</Link> : null },
                { label: "Contact", value: contact ? `${contact.first_name} ${contact.last_name}` : primary ? `${primary.first_name} ${primary.last_name} (primary)` : null },
                { label: "Period", value: `${dateTime(q.starts_at)} → ${dateTime(q.ends_at)}` },
                { label: "Deposit", value: money(q.deposit_amount, q.currency) },
                { label: "Valid until", value: date(q.valid_until) },
                { label: "Delivery", value: q.delivery_required ? formatAddress(q.delivery_address) ?? "Requested" : "Customer pickup" },
                { label: "Payment terms", value: q.payment_terms },
                { label: "Sent", value: q.sent_at ? `${dateTime(q.sent_at)}${q.sent_to_email ? ` · ${q.sent_to_email}` : ""}` : null },
                { label: q.status === "REJECTED" ? "Rejected" : "Accepted", value: q.status === "REJECTED" ? `${dateTime(q.rejected_at)}${q.rejection_reason ? ` — ${q.rejection_reason}` : ""}` : q.accepted_at ? `${dateTime(q.accepted_at)} · ${q.accepted_by_name ?? ""} (${humanize(q.acceptance_method ?? "OTHER")})` : null },
              ]} />
              {q.notes ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{q.notes}</p> : null}
            </PanelBody>
          </Panel>

          <LinesEditor
            quotationId={q.id}
            currency={q.currency}
            editable={canWrite && isDraft}
            lines={q.rental_quotation_items as unknown as QuotationLine[]}
            taxRates={taxRates.map((t) => ({ id: t.id, label: `${t.name} (${Number(t.rate_percent)} %)`, isDefault: t.is_default }))}
            totals={{ subtotal: q.subtotal, discount: q.discount_total, net: q.net_total, tax: q.tax_total, total: q.total }}
          />

          {q.terms_and_conditions ? (
            <Panel><PanelHeader title="Terms and conditions" /><PanelBody><p className="whitespace-pre-wrap text-xs text-muted">{q.terms_and_conditions}</p></PanelBody></Panel>
          ) : null}
        </div>
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Versions" />
            <PanelBody flush>
              <ul className="divide-y divide-line">
                {q.versions.map((v) => (
                  <li key={v.id}>
                    <Link href={`/rental/quotations/${v.id}`} className={`flex items-center justify-between px-5 py-2.5 hover:bg-neutral-050 ${v.id === q.id ? "bg-neutral-050" : ""}`}>
                      <span className="text-sm"><span className="font-semibold text-strong">{v.quotation_number}</span> <span className="font-mono text-[11px] text-muted">v{v.version}</span><span className="block text-xs text-muted">{dateTime(v.sent_at ?? v.created_at)}</span></span>
                      <span className="flex items-center gap-2"><span className="num text-xs">{money(v.total, v.currency)}</span><Badge tone={statusTone(v.status)}>{humanize(v.status)}</Badge></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </PanelBody>
          </Panel>
          {q.converted_order_id ? <Panel><PanelBody className="pt-5"><Link className="text-sm font-semibold text-voltage-600 hover:underline" href={`/rental/orders/${q.converted_order_id}`}>Open the rental order →</Link></PanelBody></Panel> : null}
          <InternalNotes quotationId={q.id} value={q.internal_notes} canWrite={canWrite} />
        </div>
      </div>
    </>
  );
}
