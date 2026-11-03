import { PageHeader } from "@wiievent/ui";
import { requirePermission } from "@/server/auth/session";
import { customerOptions, orderOptions, projectOptions } from "@/server/modules/finance/lookups";
import { str, type SearchParams } from "@/lib/search-params";
import { NewInvoiceForm } from "./new-invoice-form";

export const metadata = { title: "New invoice" };
export const dynamic = "force-dynamic";

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("finance.invoices.write");
  const [customers, orders, projects] = await Promise.all([customerOptions(db), orderOptions(db), projectOptions(db)]);
  const rentalOrderId = str(sp, "rentalOrderId");
  const eventProjectId = str(sp, "eventProjectId");
  const initial = rentalOrderId ? "RENTAL_ORDER" : eventProjectId ? "EVENT_PROJECT" : str(sp, "customerId") ? "MANUAL" : "RENTAL_ORDER";
  return (
    <>
      <PageHeader crumbs={[{ label: "Invoices", href: "/finance/invoices" }, { label: "New" }]} eyebrow="Finance" title="New invoice"
        description="Every invoice starts as a draft. Lines and totals come from the source document and are computed by the database; you can still edit draft lines before issuing." />
      <NewInvoiceForm initialSource={initial} customers={customers} orders={orders} projects={projects}
        defaults={{ rentalOrderId, eventProjectId, customerId: str(sp, "customerId") }} />
    </>
  );
}
