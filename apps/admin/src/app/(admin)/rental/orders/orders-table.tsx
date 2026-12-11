"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Users, X } from "lucide-react";
import { Badge, Button, Dialog, DialogContent, DialogTrigger, statusTone } from "@wiievent/ui";
import { RENTAL_ORDER_STATUSES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { DateRangeFilter, ToggleFilter } from "@/components/rental/filters";
import { CustomerPicker } from "@/components/rental/shared";
import { isOverdue } from "@/components/rental/utils";
import { dateTime, money } from "@/lib/format";

export interface OrderRow {
  id: string; order_number: string; status: string; currency: string; starts_at: string; ends_at: string; return_due_at: string | null; total: number | null; deposit_required: number | null; deposit_status: string;
  delivery_required: boolean; customer: { id: string; display_name: string; customer_number: string } | null; warehouse: { id: string; code: string; name: string } | null;
}

function CustomerFilter({ customer }: { customer: { id: string; name: string } | null }) {
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const set = (id: string | null) => { const next = new URLSearchParams(params.toString()); if (id) next.set("customerId", id); else next.delete("customerId"); next.delete("page"); router.push(`${pathname}?${next.toString()}`); };
  if (customer) return <Badge tone="voltage" className="h-10 px-4 normal-case tracking-normal text-[13px]">{customer.name}<button type="button" aria-label="Clear customer filter" onClick={() => set(null)}><X className="h-3.5 w-3.5" /></button></Badge>;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary" leftIcon={<Users className="h-4 w-4" />}>Customer</Button></DialogTrigger>
      <DialogContent title="Filter by customer" size="sm"><CustomerPicker onSelect={(c) => { setOpen(false); set(c.id); }} /></DialogContent>
    </Dialog>
  );
}

export function OrdersTable(props: { rows: OrderRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; warehouses: { value: string; label: string }[]; customer: { id: string; name: string } | null; showMoney: boolean }) {
  const { warehouses, customer, showMoney, ...rest } = props;
  return (
    <DataTable<OrderRow>
      {...rest}
      rowKey={(r) => r.id}
      rowHref={(r) => `/rental/orders/${r.id}`}
      searchPlaceholder="Search order number or notes…"
      filters={
        <>
          <FilterSelect param="status" label="Status" options={RENTAL_ORDER_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
          {warehouses.length > 1 ? <FilterSelect param="warehouseId" label="Warehouse" options={warehouses} /> : null}
          <CustomerFilter customer={customer} />
          <DateRangeFilter />
          <ToggleFilter param="overdue" label="Overdue returns" />
        </>
      }
      emptyTitle="No rental orders"
      emptyDescription="Orders are created from accepted quotations."
      columns={[
        { key: "order_number", header: "Order", sortable: true, cell: (r) => (
          <span className="flex items-center gap-2">
            {isOverdue(r) ? <AlertTriangle className="h-4 w-4 text-danger-500" aria-label="Overdue return" /> : null}
            <span className="block"><span className="block font-semibold text-strong">{r.order_number}</span><span className="text-[11px] text-muted">{r.delivery_required ? "Delivery" : "Pickup"}{r.warehouse ? ` · ${r.warehouse.code}` : ""}</span></span>
          </span>
        ) },
        { key: "customer", header: "Customer", cell: (r) => r.customer?.display_name ?? "—" },
        { key: "starts_at", header: "Starts", sortable: true, cell: (r) => <span className="num text-xs">{dateTime(r.starts_at)}</span> },
        { key: "ends_at", header: "Return due", sortable: true, cell: (r) => <span className={`num text-xs ${isOverdue(r) ? "font-semibold text-danger-500" : ""}`}>{dateTime(r.return_due_at ?? r.ends_at)}</span> },
        ...(showMoney ? [{ key: "total", header: "Total", sortable: true, align: "right" as const, cell: (r: OrderRow) => <span className="num font-semibold">{money(r.total, r.currency)}</span> }] : []),
        // Without the amount, the status tells whether a deposit exists (an order without deposit is WAIVED).
        { key: "deposit", header: "Deposit", cell: (r) => (r.deposit_required === null ? r.deposit_status !== "WAIVED" : Number(r.deposit_required) > 0) ? <Badge tone={statusTone(r.deposit_status)}>{humanize(r.deposit_status)}</Badge> : <span className="text-xs text-neutral-400">None</span> },
        { key: "status", header: "Status", sortable: true, cell: (r) => <span className="flex flex-wrap gap-1"><Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge>{isOverdue(r) ? <Badge tone="danger">Overdue</Badge> : null}</span> },
      ]}
    />
  );
}
