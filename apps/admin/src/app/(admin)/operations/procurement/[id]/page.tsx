import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { idParam } from "@wiievent/validation";
import { hasPermission, requirePermission } from "@/server/auth/session";
import * as pr from "@/server/modules/operations/service-procurement";
import { referenceTargets } from "@/server/modules/operations/service-workforce";
import { formatAddress } from "@/server/modules/operations/helpers";
import { date, dateTime } from "@/lib/format";
import { PoActions, PoHeaderDialog, PoLines, type PoItem, type RateCardOption, type TaxRateOption } from "./po-editor";

export const dynamic = "force-dynamic";

const STEPS = ["DRAFT", "SENT", "CONFIRMED", "PARTIALLY_RECEIVED", "RECEIVED"] as const;

export default async function PurchaseOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const parsed = idParam.safeParse(await params);
  if (!parsed.success) notFound();
  const { db, actor } = await requirePermission("procurement.orders.read");
  const po = await pr.getPurchaseOrder(db, parsed.data.id);
  const perms = { write: hasPermission(actor, "procurement.orders.write"), approve: hasPermission(actor, "procurement.orders.approve"), bills: hasPermission(actor, "procurement.bills.write") };
  const editable = perms.write && !["RECEIVED", "CANCELLED"].includes(po.status);
  const [rateCards, taxRates, targets] = await Promise.all([
    perms.write && po.status === "DRAFT" ? pr.rateCardsFor(db, po.supplier_id).catch(() => []) : Promise.resolve([]),
    perms.write && po.status === "DRAFT" ? pr.activeTaxRates(db) : Promise.resolve([]),
    editable ? referenceTargets(db) : Promise.resolve({ projects: [], orders: [] }),
  ]);
  const stepIndex = STEPS.indexOf(po.status as (typeof STEPS)[number]);
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Procurement", href: "/operations/procurement" }, { label: po.po_number }]}
        eyebrow="Purchase order"
        title={po.po_number}
        meta={<><Badge tone={statusTone(po.status)}>{humanize(po.status)}</Badge>{po.supplier ? <Link href={`/operations/suppliers/${po.supplier.id}`} className="text-sm font-semibold text-voltage-600 hover:underline">{po.supplier.name}</Link> : null}</>}
        actions={<>
          {editable ? <PoHeaderDialog po={po} targets={targets} /> : null}
          <PoActions po={po} lineCount={po.purchase_order_items.length} perms={perms} />
        </>}
      />
      {po.status !== "CANCELLED" ? (
        <ol className="mb-5 flex flex-wrap items-center gap-2 text-xs" aria-label="Progress">
          {STEPS.filter((s) => s !== "PARTIALLY_RECEIVED" || po.status === "PARTIALLY_RECEIVED").map((s) => {
            const i = STEPS.indexOf(s);
            return <li key={s} className={i <= stepIndex ? "rounded-full bg-ink-900 px-3 py-1 font-semibold text-neutral-100" : "rounded-full bg-sunken px-3 py-1 text-muted"}>{humanize(s)}</li>;
          })}
        </ol>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <PoLines po={po} items={po.purchase_order_items as unknown as PoItem[]} rateCards={rateCards as unknown as RateCardOption[]} taxRates={taxRates as unknown as TaxRateOption[]} perms={perms} />
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Order" />
            <PanelBody>
              <DescriptionList columns={1} items={[
                { label: "Supplier", value: po.supplier ? <Link href={`/operations/suppliers/${po.supplier.id}`} className="text-voltage-600 hover:underline">{po.supplier.name} ({po.supplier.supplier_number})</Link> : null },
                { label: "For", value: po.project ? <Link href={`/events/projects/${po.project.id}`} className="text-voltage-600 hover:underline">{po.project.project_number} · {po.project.title}</Link> : po.order ? <Link href={`/rental/orders/${po.order.id}`} className="text-voltage-600 hover:underline">{po.order.order_number}</Link> : "Stock / overhead" },
                { label: "Expected delivery", value: dateTime(po.expected_delivery_at) },
                { label: "Delivery address", value: formatAddress(po.delivery_address) || "Company warehouse" },
                { label: "Payment terms", value: po.payment_terms },
                { label: "Approved by", value: (po.approver as { full_name: string } | null)?.full_name ?? null },
              ]} />
              {po.notes ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm"><span className="eyebrow block mb-1">Notes</span>{po.notes}</p> : null}
              {po.internal_notes ? <p className="mt-3 whitespace-pre-wrap rounded-[14px] border border-line p-3 text-sm"><span className="eyebrow block mb-1">Internal</span>{po.internal_notes}</p> : null}
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title="Timeline" />
            <PanelBody>
              <ul className="space-y-1.5 text-sm">
                <li className="flex justify-between"><span className="text-muted">Created</span><span className="num">{date(po.created_at)}</span></li>
                <li className="flex justify-between"><span className="text-muted">Sent</span><span className="num">{dateTime(po.sent_at)}</span></li>
                <li className="flex justify-between"><span className="text-muted">Confirmed</span><span className="num">{dateTime(po.confirmed_at)}</span></li>
                <li className="flex justify-between"><span className="text-muted">Received</span><span className="num">{dateTime(po.received_at)}</span></li>
                {po.cancelled_at ? <li className="flex justify-between"><span className="text-muted">Cancelled</span><span className="num">{dateTime(po.cancelled_at)}</span></li> : null}
              </ul>
            </PanelBody>
          </Panel>
        </div>
      </div>
    </>
  );
}
