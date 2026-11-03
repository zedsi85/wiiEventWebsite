import Link from "next/link";
import { Badge, TBody, TD, TH, THead, TR, Table, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { dateTime, money } from "@/lib/format";
import { MaintenanceActions } from "./maintenance";

export interface MaintenanceRow {
  id: string; status: string; kind: string; quantity: number; asset_id: string | null; starts_at: string | null; ends_at: string | null; started_at: string | null; completed_at: string | null;
  description: string | null; outcome: string | null; cost: number | null;
  equipment: { id: string; sku: string; name: string } | null; warehouse: { code: string } | null; asset: { asset_tag: string } | null;
}

/** Maintenance records with their workflow actions (start / complete / cancel). */
export function MaintenanceTable({ rows, canWrite, showEquipment = true }: { rows: MaintenanceRow[]; canWrite: boolean; showEquipment?: boolean }) {
  if (!rows.length) return <p className="px-5 pb-5 text-sm text-muted">No maintenance records.</p>;
  return (
    <Table>
      <THead><tr>{showEquipment ? <TH>Equipment</TH> : null}<TH>Kind</TH><TH>Units</TH><TH>Period</TH><TH>Status</TH><TH>Notes</TH><TH align="right">Cost</TH><TH align="right">{canWrite ? "Actions" : ""}</TH></tr></THead>
      <TBody>
        {rows.map((m) => (
          <TR key={m.id}>
            {showEquipment ? <TD>{m.equipment ? <Link href={`/rental/catalog/${m.equipment.id}?tab=maintenance`} className="font-semibold text-strong hover:underline">{m.equipment.name}</Link> : "—"}<span className="block font-mono text-[11px] text-muted">{m.equipment?.sku}</span></TD> : null}
            <TD><Badge tone="neutral">{humanize(m.kind)}</Badge></TD>
            <TD className="text-sm">{m.asset ? <span className="font-mono text-xs">{m.asset.asset_tag}</span> : <span className="num">{m.quantity} unit{m.quantity > 1 ? "s" : ""}</span>}<span className="block text-[11px] text-muted">{m.warehouse?.code}</span></TD>
            <TD className="text-xs num">{dateTime(m.starts_at)}<span className="block text-muted">→ {dateTime(m.ends_at)}</span></TD>
            <TD><Badge tone={statusTone(m.status)}>{humanize(m.status)}</Badge>{m.completed_at ? <span className="block text-[11px] text-muted">{dateTime(m.completed_at)}</span> : m.started_at ? <span className="block text-[11px] text-muted">since {dateTime(m.started_at)}</span> : null}</TD>
            <TD className="max-w-64 text-xs text-muted"><span className="line-clamp-2">{m.outcome ?? m.description ?? "—"}</span></TD>
            <TD align="right" className="num text-sm">{m.cost != null ? money(m.cost) : "—"}</TD>
            <TD align="right">{canWrite ? <MaintenanceActions record={m} /> : null}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
