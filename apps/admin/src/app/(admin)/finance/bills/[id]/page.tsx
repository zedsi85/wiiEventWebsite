import Link from "next/link";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, Stat, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { getBill } from "@/server/modules/finance/service";
import { accountOptions, orderOptions, projectOptions, supplierOptions } from "@/server/modules/finance/lookups";
import { date, dateTime, money } from "@/lib/format";
import { BillActions } from "./bill-actions";

export const dynamic = "force-dynamic";

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("procurement.bills.read");
  const bill = await getBill(db, id);
  const canWrite = hasPermission(actor, "procurement.bills.write");
  const [accounts, suppliers, projects, orders] = canWrite
    ? await Promise.all([accountOptions(db), supplierOptions(db), projectOptions(db), orderOptions(db)])
    : [[], [], [], []];
  const supplier = bill.supplier as { id: string; name: string; supplier_number: string; email: string | null; tax_id: string | null } | null;
  const po = bill.purchase_order as { id: string; po_number: string; status: string; total: number } | null;
  const project = bill.event_project as { id: string; project_number: string; title: string } | null;
  const order = bill.rental_order as { id: string; order_number: string } | null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });
  const remaining = Number(bill.total) - Number(bill.paid_total);
  const overdue = ["RECEIVED", "APPROVED", "PARTIALLY_PAID"].includes(bill.status) && bill.due_date && bill.due_date < today;
  return (
    <>
      <PageHeader crumbs={[{ label: "Supplier bills", href: "/finance/bills" }, { label: bill.bill_number }]} eyebrow={supplier?.name ?? "Supplier bill"} title={bill.bill_number}
        meta={<><Badge tone={statusTone(bill.status)}>{humanize(bill.status)}</Badge>{overdue ? <Badge tone="danger">Overdue</Badge> : null}</>}
        actions={<BillActions canWrite={canWrite} accounts={accounts} lookups={{ suppliers, projects: projects.map((p) => ({ id: p.id, label: p.label })), orders: orders.map((o) => ({ id: o.id, label: o.label })) }}
          bill={{
            id: bill.id, status: bill.status, total: bill.total, paid_total: bill.paid_total, currency: bill.currency, storage_path: bill.storage_path,
            billNumber: bill.bill_number, supplierId: bill.supplier_id, purchaseOrderId: bill.purchase_order_id, eventProjectId: bill.event_project_id, rentalOrderId: bill.rental_order_id,
            billDate: bill.bill_date, dueDate: bill.due_date, netTotal: bill.net_total, taxTotal: bill.tax_total, category: bill.category, description: bill.description, notes: bill.notes,
          }} />} />
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="Total TTC" value={money(bill.total, bill.currency)} hint={`Net ${money(bill.net_total, bill.currency)} · VAT ${money(bill.tax_total, bill.currency)}`} />
        <Stat label="Paid" value={money(bill.paid_total, bill.currency)} hint={`${bill.payments.length} payment(s)`} />
        <Stat label="Remaining" value={<span className={overdue ? "text-danger-500" : undefined}>{bill.status === "CANCELLED" ? "—" : money(remaining, bill.currency)}</span>} hint={bill.due_date ? `Due ${date(bill.due_date)}` : undefined} />
      </section>
      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_360px]">
        <Panel>
          <PanelHeader title="Payments" />
          <PanelBody flush>
            {bill.payments.length ? (
              <ul className="divide-y divide-line">
                {bill.payments.map((p) => (
                  <li key={p.id}>
                    <Link href={`/finance/payments/${p.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-neutral-050">
                      <span className="text-sm"><span className="font-semibold text-strong">{p.payment_number}</span><span className="block text-xs text-muted">{humanize(p.method)} · {date(p.received_at)}{p.reference ? ` · ${p.reference}` : ""}</span></span>
                      <span className="flex items-center gap-2"><span className="num text-sm font-semibold">{money(p.amount, bill.currency)}</span>{p.status !== "CONFIRMED" ? <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge> : null}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 pb-5 text-sm text-muted">{bill.status === "APPROVED" ? "Approved and awaiting payment." : bill.status === "RECEIVED" || bill.status === "DRAFT" ? "Approve the bill before paying it." : "No payments."}</p>}
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Details" />
          <PanelBody>
            <DescriptionList columns={1} items={[
              { label: "Supplier", value: supplier ? `${supplier.name} · ${supplier.supplier_number}` : null },
              { label: "Supplier tax ID", value: supplier?.tax_id },
              { label: "Bill date", value: date(bill.bill_date) },
              { label: "Due date", value: bill.due_date ? date(bill.due_date) : null },
              { label: "Purchase order", value: po ? <Link href={`/operations/procurement/${po.id}`} className="text-voltage-600 hover:underline">{po.po_number} · {money(po.total)}</Link> : null },
              { label: "Event project", value: project ? <Link href={`/events/projects/${project.id}`} className="text-voltage-600 hover:underline">{project.project_number} · {project.title}</Link> : null },
              { label: "Rental order", value: order ? <Link href={`/rental/orders/${order.id}`} className="text-voltage-600 hover:underline">{order.order_number}</Link> : null },
              { label: "Cost category", value: bill.category },
              { label: "Approved", value: bill.approved_at ? dateTime(bill.approved_at) : null },
              { label: "Scan", value: bill.storage_path ? "Attached" : "Not uploaded" },
            ]} />
            {bill.description ? <p className="mt-4 text-sm">{bill.description}</p> : null}
            {bill.notes ? <p className="mt-3 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{bill.notes}</p> : null}
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
