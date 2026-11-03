import Link from "next/link";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, Stat, TBody, TD, TH, THead, TR, Table, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { assignableUsers, getRequest, requestAvailability } from "@/server/modules/rental/service";
import { formatAddress } from "@/components/rental/utils";
import { dateTime, money } from "@/lib/format";
import { AssignmentPanel, CustomerBlockActions, RequestActions } from "./request-actions";

export const dynamic = "force-dynamic";

export default async function RentalRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("rental.requests.read");
  const r = await getRequest(db, id);
  const [availability, users] = await Promise.all([requestAvailability(db, r).catch(() => []), assignableUsers(db)]);
  const avByEq = new Map(availability.map((a) => [a.equipment_id, a]));
  const canWrite = hasPermission(actor, "rental.requests.write");
  const canQuote = hasPermission(actor, "rental.quotations.write");
  const customer = r.customer as { id: string; display_name: string; customer_number: string; email: string | null; phone: string | null; type: string } | null;
  const shortages = r.rental_request_items.filter((i) => { const a = avByEq.get(i.equipment_id); return a && !a.is_available; }).length;
  const address = formatAddress(r.delivery_address);
  const open = ["NEW", "REVIEWING", "QUOTED"].includes(r.status);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Rental requests", href: "/rental/requests" }, { label: r.request_number }]}
        eyebrow={`${humanize(r.kind)} · ${humanize(r.source)}`}
        title={r.request_number}
        meta={<><Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge>{shortages ? <Badge tone="danger">{shortages} line(s) short</Badge> : <Badge tone="success">Available</Badge>}</>}
        actions={<RequestActions request={{ id: r.id, status: r.status, customerId: r.customer_id, convertedQuotationId: r.converted_quotation_id }} canWrite={canWrite && open} canQuote={canQuote && open} />}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Period" value={<span className="text-[17px]">{dateTime(r.starts_at)}</span>} hint={`→ ${dateTime(r.ends_at)}`} />
        <Stat label="Estimated subtotal" value={money(r.estimated_subtotal, r.currency)} hint="Catalog snapshot at submission" />
        <Stat label="Estimated total" value={money(r.estimated_total, r.currency)} hint="Incl. default VAT" />
        <Stat label="Lines" value={r.rental_request_items.length} hint={r.delivery_required ? "Delivery requested" : "Customer pickup"} />
      </section>

      {r.converted_quotation_id || r.converted_order_id || r.declined_reason ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-sm">
          {r.converted_quotation_id ? <Link className="font-semibold text-voltage-600 hover:underline" href={`/rental/quotations/${r.converted_quotation_id}`}>Open quotation →</Link> : null}
          {r.converted_order_id ? <Link className="font-semibold text-voltage-600 hover:underline" href={`/rental/orders/${r.converted_order_id}`}>Open order →</Link> : null}
          {r.declined_reason ? <span className="text-danger-500">Declined: {r.declined_reason}</span> : null}
        </div>
      ) : null}

      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Contact & customer" actions={canWrite && open ? <CustomerBlockActions requestId={r.id} hasCustomer={Boolean(r.customer_id)} /> : null} />
            <PanelBody>
              <DescriptionList columns={3} items={[
                { label: "Contact", value: r.contact_name }, { label: "E-mail", value: r.contact_email }, { label: "Phone", value: r.contact_phone },
                { label: "Company", value: r.company_name }, { label: "Customer type", value: r.customer_type ? humanize(r.customer_type) : null },
                { label: "Customer", value: customer ? <Link href={`/customers/${customer.id}`} className="text-voltage-600 hover:underline">{customer.display_name} <span className="font-mono text-[11px] text-muted">{customer.customer_number}</span></Link> : <Badge tone="warning">Not identified</Badge> },
              ]} />
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Requested equipment" description="Snapshot prices from submission; availability is live (peak commitments in the default warehouse)." />
            <PanelBody flush>
              <Table>
                <THead><tr><TH>Equipment</TH><TH align="right">Qty</TH><TH align="right">Days</TH><TH align="right">Unit (period)</TH><TH align="right">Line</TH><TH align="right">Available now</TH></tr></THead>
                <TBody>
                  {r.rental_request_items.map((i) => {
                    const eq = i.equipment as { name: string; sku: string; tracking_type: string } | null;
                    const a = avByEq.get(i.equipment_id);
                    return (
                      <TR key={i.id}>
                        <TD><span className="block font-semibold text-strong">{eq?.name ?? "—"}</span><span className="font-mono text-[11px] text-muted">{eq?.sku}{eq?.tracking_type === "SERIALIZED" ? " · serialized" : ""}</span>{i.notes ? <span className="block text-xs text-muted">{i.notes}</span> : null}</TD>
                        <TD align="right" className="num">{i.quantity}</TD>
                        <TD align="right" className="num">{i.days}</TD>
                        <TD align="right" className="num">{money(i.unit_period_price, r.currency)}</TD>
                        <TD align="right" className="num">{money(i.line_total, r.currency)}</TD>
                        <TD align="right">{a ? <Badge tone={a.is_available ? "success" : "danger"}>{a.available} / {a.quantity_total}</Badge> : <span className="text-neutral-400">—</span>}</TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Event & delivery" />
            <PanelBody>
              <DescriptionList columns={3} items={[
                { label: "Venue", value: r.venue_name }, { label: "Event type", value: r.event_type }, { label: "Delivery", value: r.delivery_required ? address ?? "Requested — address to confirm" : "Customer pickup" },
              ]} />
              {r.notes ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{r.notes}</p> : null}
            </PanelBody>
          </Panel>
        </div>
        <div className="space-y-4">
          <AssignmentPanel requestId={r.id} assignedTo={r.assigned_to} internalNotes={r.internal_notes} users={users} canWrite={canWrite} />
          <Panel>
            <PanelHeader title="Timeline" />
            <PanelBody>
              <DescriptionList columns={1} items={[{ label: "Received", value: dateTime(r.created_at) }, { label: "Last update", value: dateTime(r.updated_at) }]} />
              {r.lead_id ? <Link href={`/customers/pipeline/${r.lead_id}`} className="mt-3 inline-block text-xs font-semibold text-voltage-600 hover:underline">Open CRM lead →</Link> : null}
            </PanelBody>
          </Panel>
        </div>
      </div>
    </>
  );
}
