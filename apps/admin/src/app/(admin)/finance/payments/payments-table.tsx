"use client";

import { Badge, statusTone } from "@wiievent/ui";
import { PAYMENT_DIRECTIONS, PAYMENT_METHODS, PAYMENT_STATUSES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { DateParam } from "@/components/finance/controls";
import { date, money } from "@/lib/format";

export interface PaymentRow {
  id: string; payment_number: string; direction: string; status: string; method: string; amount: number; allocated_total: number; refunded_total?: number; currency: string;
  received_at: string; reference: string | null; rental_deposit_id: string | null;
  customer: { id: string; display_name: string } | null; supplier: { id: string; name: string } | null; account: { id: string; code: string; name: string } | null;
}
type Opt = { id: string; label: string };

export function PaymentsTable(props: { rows: PaymentRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; accounts: Opt[]; customers: Opt[]; suppliers: Opt[] }) {
  return (
    <DataTable<PaymentRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/finance/payments/${r.id}`}
      searchPlaceholder="Search number, reference or notes…"
      filters={
        <>
          <FilterSelect param="direction" label="Direction" options={PAYMENT_DIRECTIONS.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="method" label="Method" options={PAYMENT_METHODS.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="status" label="Status" options={PAYMENT_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="accountId" label="Account" options={props.accounts.map((a) => ({ value: a.id, label: a.label }))} />
          <FilterSelect param="customerId" label="Customer" options={props.customers.map((a) => ({ value: a.id, label: a.label }))} />
          <FilterSelect param="supplierId" label="Supplier" options={props.suppliers.map((a) => ({ value: a.id, label: a.label }))} />
          <FilterSelect param="unallocated" label="Allocation" allLabel="Any" options={[{ value: "true", label: "With unallocated amount" }]} />
          <DateParam param="from" label="Received from" />
          <DateParam param="to" label="Received to" />
        </>
      }
      emptyTitle="No payments"
      emptyDescription="Record customer payments, supplier payments and refunds here."
      columns={[
        { key: "payment_number", header: "Payment", sortable: true, cell: (r) => (
          <span className="block"><span className="block font-semibold text-strong">{r.payment_number}</span><span className="block text-[11px] text-muted">{humanize(r.method)}{r.reference ? ` · ${r.reference}` : ""}</span></span>
        ) },
        { key: "party", header: "Party", cell: (r) => <span className="block max-w-[220px] truncate">{r.customer?.display_name ?? r.supplier?.name ?? "—"}{r.rental_deposit_id ? <Badge tone="gold" className="ml-2">Deposit</Badge> : null}</span> },
        { key: "received_at", header: "Date", sortable: true, cell: (r) => <span className="num text-xs">{date(r.received_at)}</span> },
        { key: "account", header: "Account", cell: (r) => <span className="text-xs">{r.account?.code ?? "—"}</span> },
        { key: "amount", header: "Amount", sortable: true, align: "right", cell: (r) => <span className={`num font-semibold ${r.direction === "OUTBOUND" ? "text-muted" : "text-strong"}`}>{r.direction === "OUTBOUND" ? "−" : "+"}{money(r.amount, r.currency)}</span> },
        { key: "unallocated", header: "Unallocated", align: "right", cell: (r) => {
          const free = Number(r.amount) - Number(r.allocated_total) - Number(r.refunded_total ?? 0);
          return r.status !== "CONFIRMED" || r.rental_deposit_id || free <= 0.0005 ? <span className="text-neutral-400">—</span> : <span className="num text-warning-500 font-semibold">{money(free, r.currency)}</span>;
        } },
        { key: "status", header: "Status", align: "right", cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
      ]}
    />
  );
}
