import Link from "next/link";
import { Receipt } from "lucide-react";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, Stat, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { idParam } from "@wiievent/validation";
import { notFound } from "next/navigation";
import { hasPermission, requirePermission } from "@/server/auth/session";
import * as pr from "@/server/modules/operations/service-procurement";
import { referenceTargets } from "@/server/modules/operations/service-workforce";
import { formatAddress } from "@/server/modules/operations/helpers";
import { date, money } from "@/lib/format";
import { NewPurchaseOrderDialog } from "@/components/operations/dialogs";
import { SupplierDialog, type SupplierRow } from "../supplier-dialogs";
import { ContactsPanel, RateCardsPanel, ServicesPanel } from "./supplier-panels";

export const dynamic = "force-dynamic";

export default async function SupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const parsed = idParam.safeParse(await params);
  if (!parsed.success) notFound();
  const { id } = parsed.data;
  const { db, actor } = await requirePermission("procurement.suppliers.read");
  const canWrite = hasPermission(actor, "procurement.suppliers.write");
  const canReadPo = hasPermission(actor, "procurement.orders.read");
  const canWritePo = hasPermission(actor, "procurement.orders.write");
  const canBills = hasPermission(actor, "procurement.bills.read");
  const [s, orders, poDialogData] = await Promise.all([
    pr.getSupplier(db, id),
    canReadPo ? pr.supplierPurchaseOrders(db, id) : Promise.resolve([]),
    canWritePo ? Promise.all([pr.supplierOptions(db), referenceTargets(db)]) : Promise.resolve(null),
  ]);
  const open = orders.filter((o) => ["DRAFT", "SENT", "CONFIRMED", "PARTIALLY_RECEIVED"].includes(o.status));
  const committed = orders.filter((o) => o.status !== "CANCELLED" && o.status !== "DRAFT").reduce((sum, o) => sum + Number(o.total), 0);
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Suppliers", href: "/operations/suppliers" }, { label: s.name }]}
        eyebrow={s.supplier_number}
        title={s.name}
        meta={<>{s.category ? <Badge tone="neutral">{humanize(s.category)}</Badge> : null}{s.is_preferred ? <Badge tone="gold">Preferred</Badge> : null}{s.is_active ? null : <Badge tone="danger">Inactive</Badge>}{s.tags.map((t) => <Badge key={t} tone="voltage">{t}</Badge>)}</>}
        actions={<>
          {canBills ? <Link href={`/finance/bills?supplierId=${s.id}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-card px-5 text-sm font-semibold text-strong hover:bg-neutral-050"><Receipt className="h-4 w-4" />Supplier bills</Link> : null}
          {poDialogData ? <NewPurchaseOrderDialog suppliers={poDialogData[0]} targets={poDialogData[1]} defaultSupplierId={s.id} /> : null}
          {canWrite ? <SupplierDialog supplier={s as unknown as SupplierRow} /> : null}
        </>}
      />
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Purchase orders" value={orders.length} />
        <Stat label="Open orders" value={open.length} />
        <Stat label="Committed (sent+)" value={money(committed.toFixed(3), s.currency)} />
        <Stat label="Payment terms" value={`${s.payment_terms_days} days`} />
      </section>
      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_420px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Details" />
            <PanelBody>
              <DescriptionList columns={3} items={[
                { label: "Legal name", value: s.legal_name }, { label: "Tax ID", value: s.tax_id }, { label: "Currency", value: s.currency },
                { label: "Email", value: s.email }, { label: "Phone", value: s.phone }, { label: "Website", value: s.website ? <a className="text-voltage-600 hover:underline" href={s.website} target="_blank" rel="noreferrer">{s.website}</a> : null },
                { label: "Address", value: formatAddress(s.address) || null }, { label: "Rating", value: s.rating != null ? `${Number(s.rating).toFixed(1)} / 5` : null }, { label: "Since", value: date(s.created_at) },
              ]} />
              {s.notes ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{s.notes}</p> : null}
            </PanelBody>
          </Panel>
          <RateCardsPanel supplierId={s.id} cards={s.supplier_rate_cards as never} services={s.supplier_services as never} canWrite={canWrite} />
          {canReadPo ? (
            <Panel>
              <PanelHeader title="Purchase orders" actions={<Link href={`/operations/procurement?supplierId=${s.id}`} className="text-xs font-semibold text-voltage-600 hover:underline">All</Link>} />
              <PanelBody flush>
                {orders.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No purchase orders yet.</p> : (
                  <ul className="divide-y divide-line">
                    {orders.slice(0, 15).map((o) => (
                      <li key={o.id}>
                        <Link href={`/operations/procurement/${o.id}`} className="flex items-center justify-between px-5 py-2.5 hover:bg-neutral-050">
                          <span className="text-sm"><span className="font-semibold text-strong">{o.po_number}</span><span className="block text-xs text-muted">{o.project ? `${o.project.project_number} · ${o.project.title}` : "No project"} · {date(o.created_at)}</span></span>
                          <span className="flex items-center gap-2"><span className="num text-sm">{money(o.total, o.currency)}</span><Badge tone={statusTone(o.status)}>{humanize(o.status)}</Badge></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </PanelBody>
            </Panel>
          ) : null}
        </div>
        <div className="space-y-4">
          <ContactsPanel supplierId={s.id} contacts={s.supplier_contacts as never} canWrite={canWrite} />
          <ServicesPanel supplierId={s.id} services={s.supplier_services as never} canWrite={canWrite} />
        </div>
      </div>
    </>
  );
}
