"use client";

import { useState } from "react";
import { Badge, Dialog, DialogContent, DialogTrigger, Button } from "@wiievent/ui";
import { DataTable, FilterSelect } from "@/components/data/data-table";

interface Row { id: string; when: string; actor: string; table: string; rowId: string; operation: string; changed: string[]; oldData: unknown; newData: unknown; requestId: string | null }

const TABLES = ["customers", "equipment", "inventory_reservations", "inventory_movements", "rental_orders", "rental_quotations", "event_projects", "event_proposals", "invoices", "payments", "expenses", "profiles", "roles", "user_roles"];

function Diff({ row }: { row: Row }) {
  const [open, setOpen] = useState(false);
  const oldD = (row.oldData ?? {}) as Record<string, unknown>;
  const newD = (row.newData ?? {}) as Record<string, unknown>;
  const keys = row.operation === "UPDATE" ? row.changed : Object.keys(row.operation === "DELETE" ? oldD : newD);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="ghost" size="sm">View</Button></DialogTrigger>
      <DialogContent title={`${row.table} · ${row.operation}`} description={`${row.rowId} · ${row.when} · by ${row.actor}`} size="lg">
        <table className="w-full text-xs">
          <thead><tr className="text-left"><th className="eyebrow py-1">Column</th><th className="eyebrow py-1">Before</th><th className="eyebrow py-1">After</th></tr></thead>
          <tbody className="divide-y divide-line">
            {keys.map((k) => (
              <tr key={k}>
                <td className="py-1.5 pr-3 font-mono text-[11px] text-strong align-top">{k}</td>
                <td className="py-1.5 pr-3 font-mono text-[11px] text-danger-500 align-top break-all">{row.operation === "INSERT" ? "" : JSON.stringify(oldD[k])}</td>
                <td className="py-1.5 font-mono text-[11px] text-[#1E8A5B] align-top break-all">{row.operation === "DELETE" ? "" : JSON.stringify(newD[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DialogContent>
    </Dialog>
  );
}

export function AuditTable(props: { rows: Row[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<Row>
      {...props}
      rowKey={(r) => r.id}
      dense
      searchPlaceholder="Search table or row id…"
      filters={<FilterSelect param="table" label="Table" options={TABLES.map((t) => ({ value: t, label: t }))} />}
      columns={[
        { key: "occurred_at", header: "When", sortable: true, cell: (r) => <span className="num whitespace-nowrap text-xs">{r.when}</span> },
        { key: "actor", header: "Actor", cell: (r) => <span className="text-xs">{r.actor}</span> },
        { key: "table_name", header: "Table", sortable: true, cell: (r) => <span className="font-mono text-[11.5px]">{r.table}</span> },
        { key: "op", header: "Operation", cell: (r) => <Badge tone={r.operation === "DELETE" ? "danger" : r.operation === "INSERT" ? "success" : "voltage"}>{r.operation}</Badge> },
        { key: "row", header: "Row", cell: (r) => <span className="font-mono text-[11px] text-muted">{r.rowId.slice(0, 8)}…</span> },
        { key: "changed", header: "Changed columns", cell: (r) => <span className="text-xs text-muted">{r.changed.slice(0, 5).join(", ")}{r.changed.length > 5 ? ` +${r.changed.length - 5}` : ""}</span> },
        { key: "view", header: "", align: "right", cell: (r) => <Diff row={r} /> },
      ]}
    />
  );
}
