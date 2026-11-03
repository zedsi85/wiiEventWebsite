import { Badge, TBody, TD, TH, THead, TR, Table, type BadgeTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { dateTime, money } from "@/lib/format";
import { movementEffect } from "@/components/catalog/utils";

export interface MovementRow {
  id: string; movement_type: string; quantity: number; occurred_at: string; reason: string | null; reference_type: string | null; reference_id: string | null; unit_cost: number | null;
  equipment: { id: string; sku: string; name: string } | null; warehouse: { code: string; name: string } | null; counterpart: { code: string } | null; asset: { asset_tag: string } | null;
}

export function movementTone(type: string): BadgeTone {
  switch (type) {
    case "RECEIPT": case "TRANSFER_IN": case "RETURN": case "MAINTENANCE_IN": return "success";
    case "WRITE_OFF": return "danger";
    case "CHECKOUT": case "MAINTENANCE_OUT": return "gold";
    case "TRANSFER_OUT": return "voltage";
    default: return "neutral";
  }
}

/** Signed change with owned / on-hand semantics, e.g. "+4 owned · +4 on hand". */
export function MovementDelta({ type, quantity }: { type: string; quantity: number }) {
  const e = movementEffect(type, quantity);
  const fmt = (n: number) => (n > 0 ? `+${n}` : String(n));
  return (
    <span className="num text-xs">
      {e.total !== 0 ? <span className={e.total > 0 ? "text-[#1E8A5B]" : "text-danger-500"}>{fmt(e.total)} owned</span> : null}
      {e.total !== 0 && e.onHand !== 0 ? <span className="text-muted"> · </span> : null}
      {e.onHand !== 0 ? <span className={e.onHand > 0 ? "text-[#1E8A5B]" : "text-danger-500"}>{fmt(e.onHand)} on hand</span> : null}
    </span>
  );
}

/** Compact ledger table (server-renderable). */
export function MovementsList({ rows, showEquipment = false }: { rows: MovementRow[]; showEquipment?: boolean }) {
  if (!rows.length) return <p className="px-5 pb-5 text-sm text-muted">No movements recorded.</p>;
  return (
    <Table>
      <THead><tr><TH>When</TH><TH>Type</TH>{showEquipment ? <TH>Equipment</TH> : null}<TH>Warehouse</TH><TH align="right">Qty</TH><TH>Effect</TH><TH>Reference / reason</TH></tr></THead>
      <TBody>
        {rows.map((m) => (
          <TR key={m.id}>
            <TD className="text-xs num text-muted">{dateTime(m.occurred_at)}</TD>
            <TD><Badge tone={movementTone(m.movement_type)}>{humanize(m.movement_type)}</Badge></TD>
            {showEquipment ? <TD className="text-sm">{m.equipment?.name}<span className="block font-mono text-[11px] text-muted">{m.equipment?.sku}</span></TD> : null}
            <TD className="text-sm">{m.warehouse?.code}{m.counterpart ? <span className="text-xs text-muted"> ↔ {m.counterpart.code}</span> : null}{m.asset ? <span className="block font-mono text-[11px] text-muted">{m.asset.asset_tag}</span> : null}</TD>
            <TD align="right" className="num font-semibold">{m.quantity}</TD>
            <TD><MovementDelta type={m.movement_type} quantity={m.quantity} /></TD>
            <TD className="text-xs text-muted"><span className="block max-w-72 truncate">{[m.reference_type, m.reason].filter(Boolean).join(" · ") || "—"}</span>{m.unit_cost != null ? <span className="num">{money(m.unit_cost)} / unit</span> : null}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
