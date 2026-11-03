"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRightLeft, PackageCheck, Plus, Trash2, Truck } from "lucide-react";
import { Badge, Button, Dialog, DialogContent, DialogTrigger, Field, Input, Select, TBody, TD, TH, THead, TR, Table, Textarea, statusTone } from "@wiievent/ui";
import { api } from "@/lib/api-client";
import { dateTime } from "@/lib/format";
import { EquipmentPicker } from "@/components/catalog/equipment-picker";
import { AssetSelect } from "./asset-select";
import { opt, stockErrorMessage, type EquipmentOption, type WarehouseOption } from "./feedback";

interface Line { key: string; equipment: EquipmentOption | null; quantity: number; assetId: string }
const newLine = (): Line => ({ key: crypto.randomUUID(), equipment: null, quantity: 1, assetId: "" });

export function CreateTransferDialog({ warehouses }: { warehouses: WarehouseOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const def = warehouses.find((w) => w.is_default)?.id ?? warehouses[0]?.id ?? "";
  const [from, setFrom] = useState(def);
  const [to, setTo] = useState(warehouses.find((w) => w.id !== def)?.id ?? "");
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const patch = (key: string, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const items = lines.filter((l) => l.equipment).map((l) => ({ equipmentId: l.equipment!.id, assetId: l.equipment!.tracking_type === "SERIALIZED" ? l.assetId || undefined : undefined, quantity: l.equipment!.tracking_type === "SERIALIZED" ? 1 : l.quantity }));
    if (!items.length) { setError("Add at least one item"); return; }
    setBusy(true); setError(null);
    try {
      const res = await api.post<{ data: { transfer_number: string } }>("/api/v1/inventory/transfers", { fromWarehouseId: from, toWarehouseId: to, notes: opt(fd.get("notes")), items }, { idempotencyKey: crypto.randomUUID() });
      toast.success(`Transfer ${res.data.transfer_number} created (draft)`);
      setOpen(false); setLines([newLine()]); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild><Button variant="secondary" leftIcon={<ArrowRightLeft className="h-4 w-4" />} disabled={warehouses.length < 2}>New transfer</Button></DialogTrigger>
      <DialogContent title="New transfer" description="Created as a draft. Shipping moves units out of the source; receiving adds them to the destination." size="xl">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="From" required htmlFor="tr-from"><Select id="tr-from" value={from} onChange={(e) => { setFrom(e.target.value); setLines((ls) => ls.map((l) => ({ ...l, assetId: "" }))); }}>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}</Select></Field>
            <Field label="To" required htmlFor="tr-to"><Select id="tr-to" value={to} onChange={(e) => setTo(e.target.value)}>{warehouses.filter((w) => w.id !== from).map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}</Select></Field>
          </div>
          <div className="space-y-2">
            <p className="eyebrow">Items</p>
            {lines.map((l) => (
              <div key={l.key} className="grid items-start gap-2 rounded-[14px] border border-line p-3 sm:grid-cols-[1fr_200px_auto]">
                <EquipmentPicker value={l.equipment} onChange={(v) => patch(l.key, { equipment: v, assetId: "" })} />
                {l.equipment?.tracking_type === "SERIALIZED"
                  ? <AssetSelect equipmentId={l.equipment.id} warehouseId={from} value={l.assetId} onChange={(v) => patch(l.key, { assetId: v })} required />
                  : <Input type="number" min={1} step={1} value={l.quantity} onChange={(e) => patch(l.key, { quantity: Math.max(1, Number(e.target.value) || 1) })} aria-label="Quantity" />}
                <Button variant="ghost" size="icon" aria-label="Remove line" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [newLine()]))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
            <Button variant="ghost" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setLines((ls) => [...ls, newLine()])}>Add item</Button>
          </div>
          <Field label="Notes" htmlFor="tr-notes"><Textarea id="tr-notes" name="notes" rows={2} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy} disabled={!from || !to || from === to}>Create draft</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface TransferRow {
  id: string; transfer_number: string; status: string; shipped_at: string | null; received_at: string | null; notes: string | null; created_at: string;
  from: { code: string; name: string } | null; to: { code: string; name: string } | null;
  inventory_transfer_items: { id: string; quantity: number; equipment: { sku: string; name: string; unit: string } | null; asset: { asset_tag: string } | null }[];
}

export function TransfersTable({ rows, canWrite }: { rows: TransferRow[]; canWrite: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (t: TransferRow, action: "ship" | "receive" | "delete") => {
    if (action === "delete" && !confirm(`Discard draft ${t.transfer_number}?`)) return;
    if (action === "ship" && !confirm(`Ship ${t.transfer_number}? Units leave ${t.from?.code} now.`)) return;
    setBusy(t.id + action);
    try {
      if (action === "delete") await api.delete(`/api/v1/inventory/transfers/${t.id}`);
      else await api.post(`/api/v1/inventory/transfers/${t.id}/${action}`);
      toast.success(action === "ship" ? "Transfer shipped" : action === "receive" ? "Transfer received" : "Draft discarded");
      router.refresh();
    } catch (err) { toast.error(stockErrorMessage(err)); } finally { setBusy(null); }
  };
  if (!rows.length) return <p className="px-5 pb-5 text-sm text-muted">No transfers yet.</p>;
  return (
    <Table>
      <THead><tr><TH>Transfer</TH><TH>Route</TH><TH>Items</TH><TH>Status</TH><TH>Dates</TH><TH align="right">{canWrite ? "Actions" : ""}</TH></tr></THead>
      <TBody>
        {rows.map((t) => (
          <TR key={t.id}>
            <TD><span className="font-mono text-xs font-semibold text-strong">{t.transfer_number}</span>{t.notes ? <span className="block max-w-56 truncate text-xs text-muted">{t.notes}</span> : null}</TD>
            <TD className="text-sm">{t.from?.code} → {t.to?.code}</TD>
            <TD className="text-xs">{t.inventory_transfer_items.map((i) => <span key={i.id} className="block">{i.asset ? i.asset.asset_tag : <span className="num">{i.quantity} ×</span>} {i.equipment?.name}</span>)}</TD>
            <TD><Badge tone={statusTone(t.status)}>{t.status.replace("_", " ")}</Badge></TD>
            <TD className="text-xs text-muted num">{t.received_at ? `Received ${dateTime(t.received_at)}` : t.shipped_at ? `Shipped ${dateTime(t.shipped_at)}` : `Created ${dateTime(t.created_at)}`}</TD>
            <TD align="right">
              {canWrite ? (
                <div className="flex justify-end gap-1">
                  {t.status === "DRAFT" ? <><Button size="sm" variant="secondary" loading={busy === t.id + "ship"} onClick={() => act(t, "ship")} leftIcon={<Truck className="h-3.5 w-3.5" />}>Ship</Button><Button size="sm" variant="ghost" loading={busy === t.id + "delete"} onClick={() => act(t, "delete")} aria-label="Discard draft"><Trash2 className="h-3.5 w-3.5" /></Button></> : null}
                  {t.status === "IN_TRANSIT" ? <Button size="sm" variant="accent" loading={busy === t.id + "receive"} onClick={() => act(t, "receive")} leftIcon={<PackageCheck className="h-3.5 w-3.5" />}>Receive</Button> : null}
                </div>
              ) : null}
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
