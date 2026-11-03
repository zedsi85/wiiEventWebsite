import Link from "next/link";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, Stat, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { getInvoice, unallocatedPayments } from "@/server/modules/finance/service";
import { accountOptions, equipmentOptions, taxRateOptions } from "@/server/modules/finance/lookups";
import { date, dateTime, money } from "@/lib/format";
import { DocumentLines, type LineItem } from "./invoice-lines";
import { InvoiceActions, type InvoiceHeader } from "./invoice-actions";

export const dynamic = "force-dynamic";

interface Snapshot { name?: string; number?: string; taxId?: string | null; email?: string | null; phone?: string | null; address?: { line1?: string; city?: string; postal_code?: string | null } | null }

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("finance.invoices.read");
  const inv = await getInvoice(db, id);
  const perms = {
    write: hasPermission(actor, "finance.invoices.write"), issue: hasPermission(actor, "finance.invoices.issue"),
    cancel: hasPermission(actor, "finance.invoices.cancel"), payments: hasPermission(actor, "finance.payments.write"),
  };
  const isDraft = inv.status === "DRAFT";
  const isOpen = inv.status === "ISSUED" || inv.status === "PARTIALLY_PAID";
  const [taxRates, equipment, accounts, unallocated, contactsRes] = await Promise.all([
    isDraft ? taxRateOptions(db) : Promise.resolve([]),
    isDraft ? equipmentOptions(db) : Promise.resolve([]),
    perms.payments ? accountOptions(db) : Promise.resolve([]),
    isOpen && perms.payments ? unallocatedPayments(db, inv.customer_id) : Promise.resolve([]),
    db.from("customer_contacts").select("id,first_name,last_name,email,receives_invoices").eq("customer_id", inv.customer_id).order("is_primary", { ascending: false }),
  ]);
  const contacts = (contactsRes.data ?? []).map((c) => ({ id: c.id, label: `${c.first_name} ${c.last_name}`.trim() + (c.email ? ` · ${c.email}` : ""), email: c.email }));
  const customer = inv.customer as { id: string; display_name: string; customer_number: string; tax_id: string | null } | null;
  const contact = inv.contact as { first_name: string; last_name: string; email: string | null; phone: string | null } | null;
  const order = inv.rental_order as { id: string; order_number: string; status: string } | null;
  const project = inv.event_project as { id: string; project_number: string; title: string } | null;
  const snapshot = inv.customer_snapshot as Snapshot | null;
  const allocations = (inv.payment_allocations ?? []) as unknown as { id: string; amount: number; created_at: string; payment: { id: string; payment_number: string; method: string; received_at: string; status: string; reference: string | null } | null }[];
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });
  const overdue = isOpen && inv.due_date && inv.due_date < today;
  const title = inv.invoice_number ?? inv.draft_reference;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Invoices", href: "/finance/invoices" }, { label: title }]}
        eyebrow={`${humanize(inv.kind)} invoice · ${inv.division === "RENTAL" ? "Rental" : "Event production"}`}
        title={title}
        meta={<>
          <Badge tone={statusTone(inv.status)}>{humanize(inv.status)}</Badge>
          {overdue ? <Badge tone="danger">Overdue</Badge> : null}
          <Link href={`/customers/${inv.customer_id}`} className="text-sm font-semibold text-voltage-600 hover:underline">{customer?.display_name ?? snapshot?.name}</Link>
        </>}
        actions={<InvoiceActions inv={inv as unknown as InvoiceHeader} perms={perms} accounts={accounts} customer={{ id: inv.customer_id, label: customer?.display_name ?? "Customer" }}
          contacts={contacts} unallocated={unallocated} lines={inv.invoice_items as unknown as LineItem[]} />}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total TTC" value={money(inv.total, inv.currency)} hint={`Net HT ${money(inv.net_total, inv.currency)} · VAT ${money(inv.tax_total, inv.currency)}`} />
        <Stat label="Paid" value={money(inv.paid_total, inv.currency)} hint={`${allocations.length} allocation(s)`} />
        <Stat label="Credited" value={money(inv.credited_total, inv.currency)} hint={`${(inv.credit_notes ?? []).length} credit note(s)`} />
        <Stat label="Balance due" value={<span className={overdue ? "text-danger-500" : undefined}>{isDraft || inv.status === "CANCELLED" ? "—" : money(inv.balance_due, inv.currency)}</span>} hint={inv.due_date ? `Due ${date(inv.due_date)}` : "Due date set on issue"} />
      </section>

      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <DocumentLines basePath={`/api/v1/invoices/${inv.id}`} lines={inv.invoice_items as unknown as LineItem[]} editable={isDraft && perms.write} taxRates={taxRates} equipment={equipment} currency={inv.currency}
            totals={inv} lockedNote={isDraft ? undefined : "Issued invoices are immutable: amounts, lines and the customer snapshot are frozen. Use a credit note to correct, or cancel if nothing was paid."} />

          <Panel>
            <PanelHeader title="Payments" description="Confirmed allocations to this invoice" />
            <PanelBody flush>
              {allocations.length ? (
                <ul className="divide-y divide-line">
                  {allocations.map((a) => (
                    <li key={a.id}>
                      <Link href={`/finance/payments/${a.payment?.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-neutral-050">
                        <span className="text-sm"><span className="font-semibold text-strong">{a.payment?.payment_number}</span><span className="block text-xs text-muted">{humanize(a.payment?.method ?? "")} · {date(a.payment?.received_at)}{a.payment?.reference ? ` · ${a.payment.reference}` : ""}</span></span>
                        <span className="flex items-center gap-2"><span className="num text-sm font-semibold">{money(a.amount, inv.currency)}</span>{a.payment?.status !== "CONFIRMED" ? <Badge tone={statusTone(a.payment?.status)}>{humanize(a.payment?.status ?? "")}</Badge> : null}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 pb-5 text-sm text-muted">No payment allocated yet.</p>}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Credit notes" />
            <PanelBody flush>
              {(inv.credit_notes ?? []).length ? (
                <ul className="divide-y divide-line">
                  {inv.credit_notes.map((c) => (
                    <li key={c.id}>
                      <Link href={`/finance/credit-notes/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-neutral-050">
                        <span className="text-sm"><span className="font-semibold text-strong">{c.credit_note_number ?? "Draft credit note"}</span><span className="block text-xs text-muted">{c.reason}</span></span>
                        <span className="flex items-center gap-2"><span className="num text-sm">−{money(c.total, inv.currency)}</span><Badge tone={statusTone(c.status)}>{humanize(c.status)}</Badge></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 pb-5 text-sm text-muted">No credit notes.</p>}
            </PanelBody>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Details" />
            <PanelBody>
              <DescriptionList columns={1} items={[
                { label: "Number", value: inv.invoice_number ?? <span className="text-muted">Assigned on issue ({inv.draft_reference})</span> },
                { label: "Issue date", value: inv.issue_date ? date(inv.issue_date) : null },
                { label: "Due date", value: inv.due_date ? date(inv.due_date) : null },
                { label: "Payment terms", value: inv.payment_terms },
                { label: "Contact", value: contact ? `${contact.first_name} ${contact.last_name}${contact.email ? ` · ${contact.email}` : ""}` : null },
                { label: "Issued", value: inv.issued_at ? dateTime(inv.issued_at) : null },
                ...(inv.status === "CANCELLED" ? [{ label: "Cancelled", value: `${dateTime(inv.cancelled_at)} — ${inv.cancellation_reason ?? ""}` }] : []),
                { label: "PDF", value: inv.document ? `Version ${(inv.document as { current_version: number }).current_version}` : "Not generated yet" },
              ]} />
              {inv.notes ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{inv.notes}</p> : null}
              {inv.internal_notes ? <p className="mt-3 whitespace-pre-wrap rounded-[14px] border border-dashed border-line p-3 text-xs text-muted"><span className="eyebrow block">Internal</span>{inv.internal_notes}</p> : null}
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title={snapshot ? "Billed to (frozen at issue)" : "Customer"} />
            <PanelBody>
              <DescriptionList columns={1} items={[
                { label: "Name", value: snapshot?.name ?? customer?.display_name },
                { label: "Matricule fiscal", value: snapshot?.taxId ?? customer?.tax_id },
                { label: "Address", value: snapshot?.address ? [snapshot.address.line1, [snapshot.address.postal_code, snapshot.address.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") : null },
                { label: "Code", value: snapshot?.number ?? customer?.customer_number },
              ]} />
            </PanelBody>
          </Panel>
          {order || project ? (
            <Panel>
              <PanelHeader title="Source" />
              <PanelBody className="space-y-2 text-sm">
                {order ? <Link href={`/rental/orders/${order.id}`} className="flex items-center justify-between font-semibold text-voltage-600 hover:underline">Rental order {order.order_number}<Badge tone={statusTone(order.status)}>{humanize(order.status)}</Badge></Link> : null}
                {project ? <Link href={`/events/projects/${project.id}`} className="block font-semibold text-voltage-600 hover:underline">Event project {project.project_number} · {project.title}</Link> : null}
              </PanelBody>
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
