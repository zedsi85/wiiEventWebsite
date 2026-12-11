import Link from "next/link";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, Stat, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { customerStats, getCustomer } from "@/server/modules/crm/service";
import { date, dateTime, money } from "@/lib/format";
import { EditCustomerButton } from "../customer-dialogs";
import { ContactsPanel, AddressesPanel, NotesPanel } from "./customer-panels";
import { CustomerCreditPanel } from "@/components/finance/customer-credit";

export const dynamic = "force-dynamic";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("crm.customers.read");
  const [c, stats] = await Promise.all([getCustomer(db, id), customerStats(db, id)]);
  const canWrite = hasPermission(actor, "crm.customers.write");
  const owner = c.owner as { id: string; full_name: string } | null;
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Customers", href: "/customers" }, { label: c.display_name }]}
        eyebrow={c.customer_number}
        title={c.display_name}
        meta={<><Badge tone="neutral">{humanize(c.type)}</Badge>{!c.is_active ? <Badge tone="danger">Inactive</Badge> : null}{c.tags.map((t) => <Badge key={t} tone="voltage">{t}</Badge>)}</>}
        actions={canWrite ? <EditCustomerButton customer={c as never} /> : null}
      />
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Rental orders" value={stats.orders.count} />
        <Stat label="Event projects" value={stats.projects.count} />
        <Stat label="Invoices" value={stats.invoices.count} hint={`${money(stats.invoices.outstanding)} outstanding`} />
        <Stat label="Quotations" value={stats.quotations.count} />
      </section>
      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Details" />
            <PanelBody>
              <DescriptionList columns={3} items={[
                { label: "Legal name", value: c.legal_name }, { label: "Tax ID", value: c.tax_id }, { label: "Registration", value: c.registration_number },
                { label: "Email", value: c.email }, { label: "Phone", value: c.phone }, { label: "Website", value: c.website ? <a className="text-voltage-600 hover:underline" href={c.website} target="_blank" rel="noreferrer">{c.website}</a> : null },
                { label: "Industry", value: c.industry }, { label: "Payment terms", value: `${c.payment_terms_days} days` }, { label: "Credit limit", value: c.credit_limit ? money(c.credit_limit) : null },
                { label: "Owner", value: owner?.full_name }, { label: "Source", value: c.source ? humanize(c.source) : null }, { label: "Customer since", value: date(c.created_at) },
              ]} />
              {c.notes ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{c.notes}</p> : null}
            </PanelBody>
          </Panel>
          <ContactsPanel customerId={c.id} contacts={c.customer_contacts} canWrite={canWrite} />
          <AddressesPanel customerId={c.id} addresses={c.customer_addresses} canWrite={canWrite} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel>
              <PanelHeader title="Rental orders" actions={<Link href={`/rental/orders?customerId=${c.id}`} className="text-xs font-semibold text-voltage-600 hover:underline">All</Link>} />
              <PanelBody flush>
                {stats.orders.recent.length ? <ul className="divide-y divide-line">{stats.orders.recent.map((o) => (
                  <li key={o.id}><Link href={`/rental/orders/${o.id}`} className="flex items-center justify-between px-5 py-2.5 hover:bg-neutral-050"><span className="text-sm"><span className="font-semibold text-strong">{o.order_number}</span><span className="block text-xs text-muted">{dateTime(o.starts_at)}</span></span><span className="flex items-center gap-2"><span className="num text-sm">{money(o.total, o.currency)}</span><Badge tone={statusTone(o.status)}>{o.status}</Badge></span></Link></li>
                ))}</ul> : <p className="px-5 pb-5 text-sm text-muted">No rental orders.</p>}
              </PanelBody>
            </Panel>
            <Panel>
              <PanelHeader title="Event projects" actions={<Link href={`/events/projects?customerId=${c.id}`} className="text-xs font-semibold text-voltage-600 hover:underline">All</Link>} />
              <PanelBody flush>
                {stats.projects.recent.length ? <ul className="divide-y divide-line">{stats.projects.recent.map((p) => (
                  <li key={p.id}><Link href={`/events/projects/${p.id}`} className="flex items-center justify-between px-5 py-2.5 hover:bg-neutral-050"><span className="text-sm"><span className="font-semibold text-strong">{p.title}</span><span className="block text-xs text-muted">{p.project_number} · {dateTime(p.starts_at)}</span></span><span className="flex items-center gap-2"><span className="num text-sm">{money(p.contract_value, p.currency)}</span><Badge tone={statusTone(p.status)}>{p.status}</Badge></span></Link></li>
                ))}</ul> : <p className="px-5 pb-5 text-sm text-muted">No event projects.</p>}
              </PanelBody>
            </Panel>
          </div>
          <Panel>
            <PanelHeader title="Invoices" actions={<Link href={`/finance/invoices?customerId=${c.id}`} className="text-xs font-semibold text-voltage-600 hover:underline">All</Link>} />
            <PanelBody flush>
              {stats.invoices.recent.length ? <ul className="divide-y divide-line">{stats.invoices.recent.map((i) => (
                <li key={i.id}><Link href={`/finance/invoices/${i.id}`} className="flex items-center justify-between px-5 py-2.5 hover:bg-neutral-050"><span className="text-sm"><span className="font-semibold text-strong">{i.invoice_number}</span><span className="block text-xs text-muted">Issued {date(i.issue_date)} · due {date(i.due_date)}</span></span><span className="flex items-center gap-2"><span className="num text-sm">{money(i.total, i.currency)}</span>{Number(i.balance_due) > 0 ? <span className="num text-xs text-danger-500">{money(i.balance_due, i.currency)} due</span> : null}<Badge tone={statusTone(i.status)}>{i.status}</Badge></span></Link></li>
              ))}</ul> : <p className="px-5 pb-5 text-sm text-muted">No invoices.</p>}
            </PanelBody>
          </Panel>
        </div>
        <div className="space-y-4">
          {hasPermission(actor, "finance.payments.read") ? <CustomerCreditPanel customerId={c.id} /> : null}
          <NotesPanel customerId={c.id} notes={c.customer_notes as never} canWrite={canWrite} />
          <Panel>
            <PanelHeader title="Documents" />
            <PanelBody>
              {c.customer_documents.length ? <ul className="space-y-1.5 text-sm">{c.customer_documents.map((d) => <li key={d.id} className="flex justify-between"><span>{d.title}</span><span className="text-xs text-muted">{date(d.created_at)}</span></li>)}</ul> : <p className="text-sm text-muted">No documents uploaded.</p>}
            </PanelBody>
          </Panel>
        </div>
      </div>
    </>
  );
}
