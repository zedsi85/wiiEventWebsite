"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MinusCircle, PackagePlus, SlidersHorizontal, Tag } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea, type ButtonVariant } from "@wiievent/ui";
import { ASSET_CONDITIONS, humanize } from "@wiievent/shared/enums";
import { api } from "@/lib/api-client";
import { EquipmentPicker } from "@/components/catalog/equipment-picker";
import { AssetSelect } from "./asset-select";
import { opt, stockErrorMessage, type EquipmentOption, type WarehouseOption } from "./feedback";

type Kind = "RECEIPT" | "ADJUSTMENT" | "WRITE_OFF";
const META: Record<Kind, { title: string; button: string; icon: React.ReactNode; description: string }> = {
  RECEIPT: { title: "Stock receipt", button: "Receipt", icon: <PackagePlus className="h-4 w-4" />, description: "Units received into a warehouse (purchase, return from supplier, found stock)." },
  ADJUSTMENT: { title: "Stock adjustment", button: "Adjust", icon: <SlidersHorizontal className="h-4 w-4" />, description: "Correct the count after a physical inventory. Use a negative quantity to remove units." },
  WRITE_OFF: { title: "Write-off", button: "Write off", icon: <MinusCircle className="h-4 w-4" />, description: "Units permanently removed from stock (broken beyond repair, lost, sold)." },
};

/** Receipt / adjustment / write-off → POST /api/v1/inventory/movements (record_inventory_movement). */
export function MovementDialog({ kind, warehouses, equipment, defaultWarehouseId, variant = "secondary", size = "md" }: { kind: Kind; warehouses: WarehouseOption[]; equipment?: EquipmentOption; defaultWarehouseId?: string; variant?: ButtonVariant; size?: "sm" | "md" }) {
  const router = useRouter();
  const meta = META[kind];
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [item, setItem] = useState<EquipmentOption | null>(equipment ?? null);
  const [warehouseId, setWarehouseId] = useState(defaultWarehouseId ?? warehouses.find((w) => w.is_default)?.id ?? warehouses[0]?.id ?? "");
  const [assetId, setAssetId] = useState("");
  const serialized = item?.tracking_type === "SERIALIZED";
  const blocked = serialized && kind !== "WRITE_OFF";

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!item) { setError("Choose an equipment item"); return; }
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.post("/api/v1/inventory/movements", {
        equipmentId: item.id, warehouseId, movementType: kind,
        quantity: serialized ? 1 : Number(fd.get("quantity")),
        assetId: serialized ? assetId || undefined : undefined,
        unitCost: opt(fd.get("unitCost")), reason: opt(fd.get("reason")),
      }, { idempotencyKey: crypto.randomUUID() });
      toast.success(`${meta.title} recorded`);
      setOpen(false); setAssetId(""); if (!equipment) setItem(null);
      router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild><Button variant={variant} size={size} leftIcon={meta.icon}>{meta.button}</Button></DialogTrigger>
      <DialogContent title={meta.title} description={meta.description}>
        <form onSubmit={submit} className="space-y-4">
          {!equipment ? <Field label="Equipment" required htmlFor="mv-eq"><EquipmentPicker id="mv-eq" value={item} onChange={(v) => { setItem(v); setAssetId(""); }} /></Field> : <p className="text-sm"><span className="font-semibold text-strong">{equipment.name}</span> <span className="font-mono text-xs text-muted">{equipment.sku}</span></p>}
          <Field label="Warehouse" required htmlFor="mv-wh">
            <Select id="mv-wh" value={warehouseId} onChange={(e) => { setWarehouseId(e.target.value); setAssetId(""); }} required>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
            </Select>
          </Field>
          {blocked ? (
            <p className="rounded-[14px] bg-warning-050 p-3 text-sm text-[#9A6412]">This item is serialized. Add stock by registering assets on the equipment&apos;s Stock tab; remove stock by writing off a specific asset.</p>
          ) : serialized ? (
            <Field label="Asset" required htmlFor="mv-asset"><AssetSelect id="mv-asset" equipmentId={item!.id} warehouseId={warehouseId} value={assetId} onChange={setAssetId} statuses={["IN_STOCK", "DAMAGED"]} required /></Field>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={kind === "ADJUSTMENT" ? "Quantity (+/−)" : "Quantity"} required htmlFor="mv-qty" hint={item?.unit ? `in ${item.unit}` : undefined}>
                <Input id="mv-qty" name="quantity" type="number" step={1} min={kind === "ADJUSTMENT" ? undefined : 1} required defaultValue={kind === "ADJUSTMENT" ? "" : "1"} />
              </Field>
              {kind === "RECEIPT" ? <Field label="Unit cost (TND)" htmlFor="mv-cost"><Input id="mv-cost" name="unitCost" inputMode="decimal" placeholder="0.000" /></Field> : null}
            </div>
          )}
          <Field label="Reason" required={kind !== "RECEIPT"} htmlFor="mv-reason"><Textarea id="mv-reason" name="reason" rows={2} required={kind !== "RECEIPT"} placeholder={kind === "RECEIPT" ? "Supplier delivery, PO number…" : "Physical count, damage report…"} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant={kind === "WRITE_OFF" ? "danger" : "accent"} loading={busy} disabled={blocked || !item || !warehouseId}>Record</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface LocationOption { id: string; warehouse_id: string; code: string; name: string | null }

/** Register a serialized asset → POST /api/v1/inventory/assets (its RECEIPT movement is automatic). */
export function RegisterAssetDialog({ equipment, warehouses, locations, suggestedTag }: { equipment: EquipmentOption; warehouses: WarehouseOption[]; locations: LocationOption[]; suggestedTag: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState(warehouses.find((w) => w.is_default)?.id ?? warehouses[0]?.id ?? "");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.post("/api/v1/inventory/assets", {
        equipmentId: equipment.id, warehouseId, locationId: opt(fd.get("locationId")) ?? null, assetTag: opt(fd.get("assetTag")), serialNumber: opt(fd.get("serialNumber")),
        condition: fd.get("condition"), purchaseDate: opt(fd.get("purchaseDate")), purchasePrice: opt(fd.get("purchasePrice")), supplierName: opt(fd.get("supplierName")),
        warrantyUntil: opt(fd.get("warrantyUntil")), nextMaintenanceAt: opt(fd.get("nextMaintenanceAt")), notes: opt(fd.get("notes")),
      }, { idempotencyKey: crypto.randomUUID() });
      toast.success("Asset registered and received into stock");
      setOpen(false); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };
  const whLocations = locations.filter((l) => l.warehouse_id === warehouseId);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild><Button variant="accent" size="sm" leftIcon={<Tag className="h-3.5 w-3.5" />}>Register asset</Button></DialogTrigger>
      <DialogContent title="Register asset" description={`${equipment.name} · each physical unit gets its own tag.`} size="lg">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Asset tag" required htmlFor="as-tag"><Input id="as-tag" name="assetTag" required defaultValue={suggestedTag} /></Field>
            <Field label="Serial number" htmlFor="as-sn"><Input id="as-sn" name="serialNumber" /></Field>
            <Field label="Warehouse" required htmlFor="as-wh"><Select id="as-wh" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}</Select></Field>
            <Field label="Location" htmlFor="as-loc"><Select id="as-loc" name="locationId" key={warehouseId}><option value="">—</option>{whLocations.map((l) => <option key={l.id} value={l.id}>{l.code}{l.name ? ` · ${l.name}` : ""}</option>)}</Select></Field>
            <Field label="Condition" htmlFor="as-cond"><Select id="as-cond" name="condition" defaultValue="NEW">{ASSET_CONDITIONS.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></Field>
            <Field label="Purchase price (TND)" htmlFor="as-price"><Input id="as-price" name="purchasePrice" inputMode="decimal" /></Field>
            <Field label="Purchase date" htmlFor="as-pd"><Input id="as-pd" name="purchaseDate" type="date" /></Field>
            <Field label="Supplier" htmlFor="as-sup"><Input id="as-sup" name="supplierName" /></Field>
            <Field label="Warranty until" htmlFor="as-war"><Input id="as-war" name="warrantyUntil" type="date" /></Field>
            <Field label="Next maintenance" htmlFor="as-nm"><Input id="as-nm" name="nextMaintenanceAt" type="date" /></Field>
            <Field label="Notes" htmlFor="as-notes" className="sm:col-span-2"><Textarea id="as-notes" name="notes" rows={2} /></Field>
          </div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy} disabled={!warehouseId}>Register</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface AssetEditable { id: string; asset_tag: string; serial_number: string | null; condition: string; location_id: string | null; warehouse_id: string; next_maintenance_at: string | null; warranty_until: string | null; notes: string | null }

/** Edit an asset's descriptive fields (status follows movements). */
export function EditAssetDialog({ asset, locations }: { asset: AssetEditable; locations: LocationOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.patch(`/api/v1/inventory/assets/${asset.id}`, {
        assetTag: opt(fd.get("assetTag")), serialNumber: opt(fd.get("serialNumber")) ?? null, condition: fd.get("condition"), locationId: opt(fd.get("locationId")) ?? null,
        nextMaintenanceAt: opt(fd.get("nextMaintenanceAt")) ?? null, warrantyUntil: opt(fd.get("warrantyUntil")) ?? null, notes: opt(fd.get("notes")) ?? null,
      });
      toast.success("Asset updated"); setOpen(false); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="ghost" size="sm">Edit</Button></DialogTrigger>
      <DialogContent title={`Asset ${asset.asset_tag}`}>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Asset tag" required htmlFor="ea-tag"><Input id="ea-tag" name="assetTag" required defaultValue={asset.asset_tag} /></Field>
            <Field label="Serial number" htmlFor="ea-sn"><Input id="ea-sn" name="serialNumber" defaultValue={asset.serial_number ?? ""} /></Field>
            <Field label="Condition" htmlFor="ea-cond"><Select id="ea-cond" name="condition" defaultValue={asset.condition}>{ASSET_CONDITIONS.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></Field>
            <Field label="Location" htmlFor="ea-loc"><Select id="ea-loc" name="locationId" defaultValue={asset.location_id ?? ""}><option value="">—</option>{locations.filter((l) => l.warehouse_id === asset.warehouse_id).map((l) => <option key={l.id} value={l.id}>{l.code}{l.name ? ` · ${l.name}` : ""}</option>)}</Select></Field>
            <Field label="Next maintenance" htmlFor="ea-nm"><Input id="ea-nm" name="nextMaintenanceAt" type="date" defaultValue={asset.next_maintenance_at ?? ""} /></Field>
            <Field label="Warranty until" htmlFor="ea-war"><Input id="ea-war" name="warrantyUntil" type="date" defaultValue={asset.warranty_until ?? ""} /></Field>
            <Field label="Notes" htmlFor="ea-notes" className="sm:col-span-2"><Textarea id="ea-notes" name="notes" rows={2} defaultValue={asset.notes ?? ""} /></Field>
          </div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
