"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarPlus, CheckCircle2, Play, XCircle } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea } from "@wiievent/ui";
import { ASSET_CONDITIONS, humanize } from "@wiievent/shared/enums";
import { inventory as inv } from "@wiievent/validation";
import { api } from "@/lib/api-client";
import { EquipmentPicker } from "@/components/catalog/equipment-picker";
import { AssetSelect } from "./asset-select";
import { localToIso, opt, stockErrorMessage, type EquipmentOption, type WarehouseOption } from "./feedback";

/** Schedule maintenance → POST /api/v1/inventory/maintenance (schedule_maintenance; blocks availability). */
export function ScheduleMaintenanceDialog({ warehouses, equipment, size = "md" }: { warehouses: WarehouseOption[]; equipment?: EquipmentOption; size?: "sm" | "md" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [item, setItem] = useState<EquipmentOption | null>(equipment ?? null);
  const [warehouseId, setWarehouseId] = useState(warehouses.find((w) => w.is_default)?.id ?? warehouses[0]?.id ?? "");
  const [assetId, setAssetId] = useState("");
  const serialized = item?.tracking_type === "SERIALIZED";

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!item) { setError("Choose an equipment item"); return; }
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.post("/api/v1/inventory/maintenance", {
        equipmentId: item.id, warehouseId, assetId: assetId || undefined, quantity: assetId ? 1 : Number(fd.get("quantity") || 1),
        kind: fd.get("kind"), startsAt: localToIso(fd.get("startsAt")), endsAt: localToIso(fd.get("endsAt")), description: opt(fd.get("description")),
      }, { idempotencyKey: crypto.randomUUID() });
      toast.success("Maintenance scheduled — units are blocked for the period");
      setOpen(false); setAssetId(""); if (!equipment) setItem(null);
      router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild><Button variant="accent" size={size} leftIcon={<CalendarPlus className="h-4 w-4" />}>Schedule maintenance</Button></DialogTrigger>
      <DialogContent title="Schedule maintenance" description="The units are reserved for the period, so rentals and events cannot book them." size="lg">
        <form onSubmit={submit} className="space-y-4">
          {!equipment ? <Field label="Equipment" required htmlFor="mt-eq"><EquipmentPicker id="mt-eq" value={item} onChange={(v) => { setItem(v); setAssetId(""); }} /></Field> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Warehouse" required htmlFor="mt-wh"><Select id="mt-wh" value={warehouseId} onChange={(e) => { setWarehouseId(e.target.value); setAssetId(""); }}>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}</Select></Field>
            <Field label="Kind" required htmlFor="mt-kind"><Select id="mt-kind" name="kind" defaultValue="PREVENTIVE">{inv.MAINTENANCE_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
            {serialized ? (
              <Field label="Asset" htmlFor="mt-asset" hint="Leave empty to block a quantity without naming units" className="sm:col-span-2">
                <AssetSelect id="mt-asset" equipmentId={item!.id} warehouseId={warehouseId} value={assetId} onChange={setAssetId} statuses={["IN_STOCK", "DAMAGED", "CHECKED_OUT"]} allowEmpty="Any unit (quantity)" />
              </Field>
            ) : null}
            {!assetId ? <Field label="Quantity" required htmlFor="mt-qty"><Input id="mt-qty" name="quantity" type="number" min={1} step={1} defaultValue="1" required /></Field> : null}
            <Field label="Starts" required htmlFor="mt-start"><Input id="mt-start" name="startsAt" type="datetime-local" required /></Field>
            <Field label="Ends" required htmlFor="mt-end"><Input id="mt-end" name="endsAt" type="datetime-local" required /></Field>
            <Field label="Description" htmlFor="mt-desc" className="sm:col-span-2"><Textarea id="mt-desc" name="description" rows={2} placeholder="What needs to be done" /></Field>
          </div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy} disabled={!item || !warehouseId}>Schedule</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface MaintenanceActionRow { id: string; status: string; asset_id: string | null }

/** Start / complete / cancel buttons for one maintenance record. */
export function MaintenanceActions({ record }: { record: MaintenanceActionRow }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: "start" | "cancel") => {
    if (action === "cancel" && !confirm("Cancel this maintenance and release the blocked units?")) return;
    setBusy(action);
    try { await api.post(`/api/v1/inventory/maintenance/${record.id}/${action}`); toast.success(action === "start" ? "Maintenance started — units moved out of stock" : "Maintenance cancelled"); router.refresh(); }
    catch (err) { toast.error(stockErrorMessage(err)); } finally { setBusy(null); }
  };
  const complete = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy("complete"); setError(null);
    try {
      await api.post(`/api/v1/inventory/maintenance/${record.id}/complete`, { outcome: opt(fd.get("outcome")), cost: opt(fd.get("cost")), condition: opt(fd.get("condition")) });
      toast.success("Maintenance completed — units back in stock"); setOpen(false); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(null); }
  };
  if (record.status !== "SCHEDULED" && record.status !== "IN_PROGRESS") return null;
  return (
    <div className="flex flex-wrap justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      {record.status === "SCHEDULED" ? <Button size="sm" variant="secondary" loading={busy === "start"} onClick={() => run("start")} leftIcon={<Play className="h-3.5 w-3.5" />}>Start</Button> : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button size="sm" variant="secondary" leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>Complete</Button></DialogTrigger>
        <DialogContent title="Complete maintenance">
          <form onSubmit={complete} className="space-y-4">
            <Field label="Outcome" htmlFor={`mo-${record.id}`}><Textarea id={`mo-${record.id}`} name="outcome" rows={3} placeholder="Work performed, parts replaced…" /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Cost (TND)" htmlFor={`mc-${record.id}`}><Input id={`mc-${record.id}`} name="cost" inputMode="decimal" placeholder="0.000" /></Field>
              {record.asset_id ? <Field label="Asset condition" htmlFor={`md-${record.id}`}><Select id={`md-${record.id}`} name="condition" defaultValue=""><option value="">Unchanged</option>{ASSET_CONDITIONS.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></Field> : null}
            </div>
            {error ? <p className="text-sm text-danger-500">{error}</p> : null}
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy === "complete"}>Complete</Button></div>
          </form>
        </DialogContent>
      </Dialog>
      {record.status === "SCHEDULED" ? <Button size="sm" variant="ghost" loading={busy === "cancel"} onClick={() => run("cancel")} leftIcon={<XCircle className="h-3.5 w-3.5" />}>Cancel</Button> : null}
    </div>
  );
}
