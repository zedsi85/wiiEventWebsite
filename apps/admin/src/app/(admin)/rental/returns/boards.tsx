"use client";

import Link from "next/link";
import { Badge, statusTone } from "@wiievent/ui";
import { INCIDENT_SEVERITIES, RENTAL_INCIDENT_TYPES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { ToggleFilter } from "@/components/rental/filters";
import { ResolveIncidentButton } from "@/components/rental/incident-dialogs";
import { dateTime, money } from "@/lib/format";

interface OrderRef { id: string; order_number: string; currency: string; status?: string; customer: { id: string; display_name: string } | null }

export interface ReturnBoardRow {
  id: string; order_id: string; status: string; received_at: string | null; late_days: number; late_fee: number | null; damage_charges: number; missing_charges: number; created_at: string; order: OrderRef | null;
}

export function ReturnsTable(props: { rows: ReturnBoardRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<ReturnBoardRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/rental/orders/${r.order_id}`}
      searchPlaceholder="Search order number…"
      filters={<><FilterSelect param="status" label="Status" options={["SCHEDULED", "RECEIVED", "INSPECTED", "CLOSED"].map((s) => ({ value: s, label: humanize(s) }))} /><ToggleFilter param="late" label="Late only" /></>}
      emptyTitle="No returns"
      emptyDescription="Returns are opened from the rental order once equipment comes back."
      columns={[
        { key: "order", header: "Order", cell: (r) => <span className="block"><span className="block font-semibold text-strong">{r.order?.order_number}</span><span className="text-xs text-muted">{r.order?.customer?.display_name}</span></span> },
        { key: "received_at", header: "Received", sortable: true, cell: (r) => <span className="num text-xs">{dateTime(r.received_at)}</span> },
        { key: "late_days", header: "Late", sortable: true, align: "right", cell: (r) => r.late_days > 0 ? <Badge tone="danger">{r.late_days} day(s)</Badge> : <span className="text-xs text-muted">On time</span> },
        { key: "late_fee", header: "Late fee", align: "right", cell: (r) => <span className="num">{money(r.late_fee, r.order?.currency)}</span> },
        { key: "damage_charges", header: "Damage", sortable: true, align: "right", cell: (r) => <span className="num">{money(r.damage_charges, r.order?.currency)}</span> },
        { key: "missing", header: "Missing", align: "right", cell: (r) => <span className="num">{money(r.missing_charges, r.order?.currency)}</span> },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
      ]}
    />
  );
}

export interface IncidentBoardRow {
  id: string; order_id: string; type: string; severity: string; title: string; description: string | null; quantity: number | null; charge_amount: number | null; charge_to_customer: boolean;
  invoiced: boolean; resolved_at: string | null; resolution: string | null; occurred_at: string; order: OrderRef | null;
}

export function IncidentsTable(props: { rows: IncidentBoardRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; canWrite: boolean }) {
  const { canWrite, ...rest } = props;
  return (
    <DataTable<IncidentBoardRow>
      {...rest}
      rowKey={(r) => r.id}
      searchPlaceholder="Search incident title…"
      filters={
        <>
          <FilterSelect param="type" label="Type" options={RENTAL_INCIDENT_TYPES.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="severity" label="Severity" options={INCIDENT_SEVERITIES.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="resolved" label="State" options={[{ value: "false", label: "Open" }, { value: "true", label: "Resolved" }]} />
        </>
      }
      emptyTitle="No incidents"
      emptyDescription="Incidents are created when a return is finalized (damage, missing, late) or recorded manually on an order."
      columns={[
        { key: "title", header: "Incident", cell: (r) => <span className="block min-w-0"><span className="block font-semibold text-strong">{r.title}</span><span className="block text-xs text-muted truncate">{r.description ?? ""}</span></span> },
        { key: "order", header: "Order", cell: (r) => r.order ? <Link className="text-voltage-600 hover:underline" href={`/rental/orders/${r.order_id}`}>{r.order.order_number}<span className="block text-xs text-muted">{r.order.customer?.display_name}</span></Link> : "—" },
        { key: "type", header: "Type", sortable: true, cell: (r) => <Badge tone="neutral">{humanize(r.type)}</Badge> },
        { key: "severity", header: "Severity", sortable: true, cell: (r) => <Badge tone={r.severity === "CRITICAL" || r.severity === "HIGH" ? "danger" : r.severity === "MEDIUM" ? "warning" : "neutral"}>{humanize(r.severity)}</Badge> },
        { key: "charge_amount", header: "Charge", sortable: true, align: "right", cell: (r) => r.charge_to_customer ? <span className="num font-semibold">{money(r.charge_amount, r.order?.currency)}</span> : <span className="text-xs text-muted">—</span> },
        { key: "occurred_at", header: "Occurred", sortable: true, cell: (r) => <span className="num text-xs">{dateTime(r.occurred_at)}</span> },
        { key: "state", header: "State", cell: (r) => <span className="flex flex-wrap gap-1">{r.resolved_at ? <Badge tone="success">Resolved</Badge> : <Badge tone="warning">Open</Badge>}{r.invoiced ? <Badge tone="voltage">Invoiced</Badge> : null}</span> },
        { key: "actions", header: "", align: "right", cell: (r) => (canWrite && !r.resolved_at ? <ResolveIncidentButton orderId={r.order_id} incident={r} /> : null) },
      ]}
    />
  );
}
