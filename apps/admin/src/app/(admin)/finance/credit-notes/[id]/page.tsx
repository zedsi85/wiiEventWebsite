import Link from "next/link";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, Stat, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { getCreditNote } from "@/server/modules/finance/service";
import { taxRateOptions } from "@/server/modules/finance/lookups";
import { date, dateTime, money } from "@/lib/format";
import { DocumentLines, type LineItem } from "../../invoices/[id]/invoice-lines";
import { CreditNoteActions } from "./credit-note-actions";

export const dynamic = "force-dynamic";

export default async function CreditNotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("finance.invoices.read");
  const cn = await getCreditNote(db, id);
  const canIssue = hasPermission(actor, "finance.invoices.issue");
  const isDraft = cn.status === "DRAFT";
  const taxRates = isDraft ? await taxRateOptions(db) : [];
  const inv = cn.invoice as { id: string; invoice_number: string | null; status: string; total: number; credited_total: number; paid_total: number; balance_due: number | null; issue_date: string | null; currency: string } | null;
  const customer = cn.customer as { id: string; display_name: string; customer_number: string } | null;
  const lines = (cn.credit_note_items ?? []).map((l) => ({ ...l, equipment_id: null, unit: "unit", source_type: null })) as unknown as LineItem[];
  const title = cn.credit_note_number ?? "Draft credit note";
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Invoices", href: "/finance/invoices" }, ...(inv ? [{ label: inv.invoice_number ?? "Invoice", href: `/finance/invoices/${inv.id}` }] : []), { label: title }]}
        eyebrow="Credit note (avoir)" title={title}
        meta={<><Badge tone={statusTone(cn.status)}>{humanize(cn.status)}</Badge>{customer ? <Link href={`/customers/${customer.id}`} className="text-sm font-semibold text-voltage-600 hover:underline">{customer.display_name}</Link> : null}</>}
        actions={<CreditNoteActions id={cn.id} status={cn.status} canIssue={canIssue} hasLines={lines.length > 0} invoiceId={inv?.id ?? null} />}
      />
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="Credit total TTC" value={money(cn.total, cn.currency)} hint={`Net ${money(cn.net_total, cn.currency)} · VAT ${money(cn.tax_total, cn.currency)}`} />
        <Stat label="Invoice total" value={money(inv?.total, cn.currency)} hint={`Already credited ${money(inv?.credited_total, cn.currency)}`} />
        <Stat label="Invoice balance" value={money(inv?.balance_due, cn.currency)} hint={isDraft ? "Reduced when this credit note is issued" : "After this credit note"} />
      </section>
      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_340px]">
        <DocumentLines basePath={`/api/v1/credit-notes/${cn.id}`} lines={lines} editable={isDraft && canIssue} taxRates={taxRates} equipment={[]} currency={cn.currency} totals={cn}
          allowEquipment={false} allowNegative={false} lockedNote="Issued credit notes are immutable." />
        <Panel>
          <PanelHeader title="Details" />
          <PanelBody>
            <DescriptionList columns={1} items={[
              { label: "Number", value: cn.credit_note_number ?? <span className="text-muted">Assigned on issue</span> },
              { label: "Invoice", value: inv ? <Link href={`/finance/invoices/${inv.id}`} className="text-voltage-600 hover:underline">{inv.invoice_number} · {date(inv.issue_date)}</Link> : null },
              { label: "Reason", value: cn.reason },
              { label: "Issue date", value: cn.issue_date ? date(cn.issue_date) : null },
              { label: "Issued at", value: cn.issued_at ? dateTime(cn.issued_at) : null },
              { label: "PDF", value: cn.document ? `Version ${(cn.document as { current_version: number }).current_version}` : "Not generated yet" },
            ]} />
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
