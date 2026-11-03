import Link from "next/link";
import { PageHeader } from "@wiievent/ui";
import { requirePermission } from "@/server/auth/session";
import { billPrefillFromPurchaseOrder } from "@/server/modules/finance/service";
import { orderOptions, projectOptions, supplierOptions } from "@/server/modules/finance/lookups";
import { str, type SearchParams } from "@/lib/search-params";
import { money } from "@/lib/format";
import { BillForm } from "../bill-form";

export const metadata = { title: "Record supplier bill" };
export const dynamic = "force-dynamic";

export default async function NewBillPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("procurement.bills.write");
  const poId = str(sp, "purchaseOrderId");
  const [suppliers, projects, orders, po] = await Promise.all([
    supplierOptions(db), projectOptions(db), orderOptions(db), poId && /^[0-9a-f-]{36}$/i.test(poId) ? billPrefillFromPurchaseOrder(db, poId) : Promise.resolve(null),
  ]);
  return (
    <>
      <PageHeader crumbs={[{ label: "Supplier bills", href: "/finance/bills" }, { label: "New" }]} eyebrow="Finance" title="Record supplier bill"
        description={po ? `From purchase order ${po.po_number} (${money(po.total, po.currency)} TTC). Amounts are prefilled from the order; enter the figures printed on the supplier's bill.` : "Enter the supplier's bill exactly as received. The total is computed as net + VAT."} />
      {po?.existingBills.length ? (
        <p className="mb-4 rounded-[14px] border border-warning-500/40 bg-warning-050 px-4 py-3 text-sm">
          This purchase order already has {po.existingBills.length} bill(s): {po.existingBills.map((b, i) => <span key={b.id}>{i ? ", " : ""}<Link href={`/finance/bills/${b.id}`} className="font-semibold text-voltage-600 hover:underline">{b.bill_number}</Link> ({money(b.total)})</span>)}.
        </p>
      ) : null}
      <BillForm suppliers={suppliers} projects={projects.map((p) => ({ id: p.id, label: p.label }))} orders={orders.map((o) => ({ id: o.id, label: o.label }))}
        prefill={po ? { purchaseOrderId: po.id, poNumber: po.po_number, supplierId: po.supplier_id, eventProjectId: po.event_project_id, rentalOrderId: po.rental_order_id, netTotal: po.net_total, taxTotal: po.tax_total } : undefined} />
    </>
  );
}
