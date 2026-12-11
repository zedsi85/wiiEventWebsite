"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus, Wand2 } from "lucide-react";
import { Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea } from "@wiievent/ui";
import { api } from "@/lib/api-client";
import { slugify, suggestSku } from "@/components/catalog/utils";
import { uploadEquipmentImage } from "@/components/catalog/image-upload";
import { PhotoPicker } from "@/components/catalog/photo-picker";
import { opt, stockErrorMessage } from "@/components/inventory/feedback";

export interface CategoryOption { id: string; name: string; parent_id: string | null; is_active: boolean }

/** Category options indented by depth (parents first). */
export function categoryTreeOptions(categories: CategoryOption[]) {
  const byParent = new Map<string | null, CategoryOption[]>();
  for (const c of categories) {
    const k = c.parent_id && categories.some((p) => p.id === c.parent_id) ? c.parent_id : null;
    byParent.set(k, [...(byParent.get(k) ?? []), c]);
  }
  const out: { id: string; label: string; is_active: boolean }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const c of byParent.get(parent) ?? []) { out.push({ id: c.id, label: `${"— ".repeat(depth)}${c.name}`, is_active: c.is_active }); if (depth < 10) walk(c.id, depth + 1); }
  };
  walk(null, 0);
  return out;
}

const n = (v: FormDataEntryValue | null) => { const s = opt(v); return s === undefined ? undefined : Number(s); };

/** Serialized items get one tagged unit per piece: keep the initial batch to a size that is quick to create. */
const MAX_INITIAL_SERIALIZED = 50;

export function CreateEquipmentButton({ categories, canPrice, stockWarehouse }: { categories: CategoryOption[]; canPrice: boolean; stockWarehouse?: { id: string; name: string } | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [skuTouched, setSkuTouched] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const options = useMemo(() => categoryTreeOptions(categories).filter((c) => c.is_active), [categories]);
  const shownSku = skuTouched ? sku : name ? suggestSku(name) : "";

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const serialized = fd.get("trackingType") === "SERIALIZED";
    const stockInput = opt(fd.get("initialStock"));
    const stock = stockWarehouse && stockInput ? Number(stockInput) : 0;
    if (!Number.isInteger(stock) || stock < 0) { setError("Quantity in stock must be a whole number"); return; }
    if (serialized && stock > MAX_INITIAL_SERIALIZED) { setError(`Register at most ${MAX_INITIAL_SERIALIZED} serialized units here; add the rest from the item's Stock tab`); return; }
    setBusy(true); setError(null);
    try {
      const daily = opt(fd.get("dailyPrice"));
      const body = {
        name: name.trim(), sku: skuTouched ? opt(sku) : undefined, categoryId: fd.get("categoryId"), trackingType: fd.get("trackingType"), unit: opt(fd.get("unit")) ?? "piece",
        replacementValue: opt(fd.get("replacementValue")) ?? "0", internalDailyCost: opt(fd.get("internalDailyCost")), shortDescription: opt(fd.get("shortDescription")), description: opt(fd.get("description")),
        brand: opt(fd.get("brand")), model: opt(fd.get("model")), isFeatured: fd.get("isFeatured") === "on", requiresOperator: fd.get("requiresOperator") === "on",
        pricing: canPrice && daily ? { dailyPrice: daily, weekendPrice: opt(fd.get("weekendPrice")), weeklyPrice: opt(fd.get("weeklyPrice")), monthlyPrice: opt(fd.get("monthlyPrice")), depositAmount: opt(fd.get("depositAmount")) ?? "0" } : undefined,
      };
      const res = await api.post<{ data: { id: string; sku: string } }>("/api/v1/equipment", body, { idempotencyKey: crypto.randomUUID() });
      // The item exists from here on: stock or a photo that fails is reported, never a reason to create the item twice.
      let stockFailed = false;
      if (stockWarehouse && stock > 0) {
        try {
          if (serialized) {
            for (let i = 1; i <= stock; i++) {
              await api.post("/api/v1/inventory/assets", { equipmentId: res.data.id, warehouseId: stockWarehouse.id, assetTag: `${res.data.sku}-${String(i).padStart(3, "0")}`, condition: "GOOD" }, { idempotencyKey: crypto.randomUUID() });
            }
          } else {
            await api.post("/api/v1/inventory/movements", { equipmentId: res.data.id, warehouseId: stockWarehouse.id, movementType: "RECEIPT", quantity: stock, reason: "Initial stock" }, { idempotencyKey: crypto.randomUUID() });
          }
        } catch (err) { stockFailed = true; toast.error(`Stock not recorded: ${stockErrorMessage(err)}`); }
      }
      let failed = 0;
      for (const photo of photos) {
        try { await uploadEquipmentImage(res.data.id, photo); } catch (err) { failed++; toast.error(`${photo.name}: ${stockErrorMessage(err)}`); }
      }
      if (stockFailed) toast.warning("Equipment created, but its stock was not recorded. Receive it from Inventory → Stock.");
      if (failed) toast.warning("Equipment created, but not every photo was saved. Add the missing ones here.");
      else if (!stockFailed) toast.success(photos.length ? "Equipment created with its photos" : "Equipment created");
      setOpen(false); setName(""); setSku(""); setSkuTouched(false); setPhotos([]);
      router.push(`/rental/catalog/${res.data.id}${failed ? "?tab=images" : ""}`);
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild><Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New equipment</Button></DialogTrigger>
      <DialogContent title="New equipment" size="xl">
        {options.length === 0 ? <p className="text-sm text-muted">Create a category first under Rental → Categories.</p> : (
          <form onSubmit={submit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" required htmlFor="eq-name"><Input id="eq-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={160} /></Field>
              <Field label="SKU" htmlFor="eq-sku" hint={name ? `Slug: ${slugify(name)}` : "Suggested from the name; made unique on save"}>
                <div className="flex gap-2">
                  <Input id="eq-sku" value={shownSku} onChange={(e) => { setSkuTouched(true); setSku(e.target.value.toUpperCase()); }} placeholder="AUTO" />
                  <Button variant="ghost" size="icon" aria-label="Suggest SKU from name" onClick={() => { setSkuTouched(false); setSku(""); }}><Wand2 className="h-4 w-4" /></Button>
                </div>
              </Field>
              <Field label="Category" required htmlFor="eq-cat"><Select id="eq-cat" name="categoryId" required defaultValue="">{[<option key="" value="" disabled>Select…</option>, ...options.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)]}</Select></Field>
              <Field label="Tracking" required htmlFor="eq-track" hint="Serialized = each unit has a tag (speakers, screens). Bulk = counted (chairs, cables).">
                <Select id="eq-track" name="trackingType" defaultValue="BULK"><option value="BULK">Bulk (quantity)</option><option value="SERIALIZED">Serialized (per asset)</option></Select>
              </Field>
              <Field label="Unit of measure" htmlFor="eq-unit" hint="How it is counted: piece, set, metre… Not the quantity you own."><Input id="eq-unit" name="unit" defaultValue="piece" maxLength={30} /></Field>
              {stockWarehouse ? (
                <Field label="Quantity in stock" htmlFor="eq-stock" hint={`How many you own today, received into ${stockWarehouse.name}. Without stock the website shows the item as unavailable. Serialized items get one tagged unit each (SKU-001, SKU-002…).`}>
                  <Input id="eq-stock" name="initialStock" type="number" inputMode="numeric" min={0} step={1} placeholder="0" />
                </Field>
              ) : null}
              <Field label="Replacement value (TND)" htmlFor="eq-rv"><Input id="eq-rv" name="replacementValue" inputMode="decimal" placeholder="0.000" /></Field>
              <Field label="Internal daily cost (TND)" htmlFor="eq-idc" hint="Used to cost internal use on event projects"><Input id="eq-idc" name="internalDailyCost" inputMode="decimal" /></Field>
              <Field label="Brand / model" htmlFor="eq-brand"><div className="flex gap-2"><Input id="eq-brand" name="brand" placeholder="Brand" /><Input name="model" placeholder="Model" aria-label="Model" /></div></Field>
              <Field label="Short description" htmlFor="eq-sd" className="sm:col-span-2"><Input id="eq-sd" name="shortDescription" maxLength={300} /></Field>
              <Field label="Description" htmlFor="eq-desc" className="sm:col-span-2"><Textarea id="eq-desc" name="description" rows={3} /></Field>
              <Field label="Photos" className="sm:col-span-2" hint="Customers see these on the website; the first one is the main photo. Large photos are resized automatically.">
                <PhotoPicker files={photos} onChange={setPhotos} disabled={busy} />
              </Field>
            </div>
            <div className="flex flex-wrap gap-6"><Checkbox name="isFeatured" label="Featured on the website" /><Checkbox name="requiresOperator" label="Requires an operator" /></div>
            {canPrice ? (
              <div className="rounded-[14px] border border-line p-4 space-y-3">
                <p className="eyebrow">Initial pricing (TND, valid from today)</p>
                <div className="grid gap-3 sm:grid-cols-5">
                  <Field label="Daily" htmlFor="eq-pd"><Input id="eq-pd" name="dailyPrice" inputMode="decimal" placeholder="0.000" /></Field>
                  <Field label="Weekend" htmlFor="eq-pwe"><Input id="eq-pwe" name="weekendPrice" inputMode="decimal" /></Field>
                  <Field label="Weekly" htmlFor="eq-pw"><Input id="eq-pw" name="weeklyPrice" inputMode="decimal" /></Field>
                  <Field label="Monthly" htmlFor="eq-pm"><Input id="eq-pm" name="monthlyPrice" inputMode="decimal" /></Field>
                  <Field label="Deposit / unit" htmlFor="eq-dep"><Input id="eq-dep" name="depositAmount" inputMode="decimal" placeholder="0.000" /></Field>
                </div>
                <p className="text-xs text-muted">Leave the daily price empty to add pricing later. Items without a price cannot be quoted.</p>
              </div>
            ) : <p className="text-xs text-muted">Pricing is added by a user with pricing rights.</p>}
            {error ? <p className="text-sm text-danger-500">{error}</p> : null}
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Create equipment</Button></div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export interface EquipmentEditable {
  id: string; sku: string; name: string; slug: string; category_id: string; tracking_type: string; unit: string; short_description: string | null; description: string | null;
  brand: string | null; model: string | null; replacement_value: number; internal_daily_cost: number | null; weight_kg: number | null; power_watts: number | null;
  requires_operator: boolean; setup_minutes: number; min_rental_days: number; is_rentable: boolean; is_featured: boolean; is_active: boolean; tags: string[];
}

export function EditEquipmentButton({ equipment: e, categories }: { equipment: EquipmentEditable; categories: CategoryOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = useMemo(() => categoryTreeOptions(categories), [categories]);
  const submit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.patch(`/api/v1/equipment/${e.id}`, {
        name: opt(fd.get("name")), sku: opt(fd.get("sku")), slug: opt(fd.get("slug")), categoryId: fd.get("categoryId"), trackingType: fd.get("trackingType"), unit: opt(fd.get("unit")),
        shortDescription: opt(fd.get("shortDescription")) ?? null, description: opt(fd.get("description")) ?? null, brand: opt(fd.get("brand")) ?? null, model: opt(fd.get("model")) ?? null,
        replacementValue: opt(fd.get("replacementValue")) ?? "0", internalDailyCost: opt(fd.get("internalDailyCost")) ?? null, weightKg: n(fd.get("weightKg")) ?? null, powerWatts: n(fd.get("powerWatts")) ?? null,
        setupMinutes: n(fd.get("setupMinutes")) ?? 0, minRentalDays: n(fd.get("minRentalDays")) ?? 1,
        requiresOperator: fd.get("requiresOperator") === "on", isRentable: fd.get("isRentable") === "on", isFeatured: fd.get("isFeatured") === "on", isActive: fd.get("isActive") === "on",
        tags: String(fd.get("tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean),
      });
      toast.success("Equipment updated"); setOpen(false); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild><Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>Edit</Button></DialogTrigger>
      <DialogContent title="Edit equipment" size="xl">
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Name" required htmlFor="ee-name" className="sm:col-span-2"><Input id="ee-name" name="name" defaultValue={e.name} required /></Field>
            <Field label="SKU" required htmlFor="ee-sku"><Input id="ee-sku" name="sku" defaultValue={e.sku} required /></Field>
            <Field label="Slug" htmlFor="ee-slug"><Input id="ee-slug" name="slug" defaultValue={e.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" /></Field>
            <Field label="Category" htmlFor="ee-cat"><Select id="ee-cat" name="categoryId" defaultValue={e.category_id}>{options.map((c) => <option key={c.id} value={c.id}>{c.label}{c.is_active ? "" : " (inactive)"}</option>)}</Select></Field>
            <Field label="Tracking" htmlFor="ee-track" hint="Locked once stock moved"><Select id="ee-track" name="trackingType" defaultValue={e.tracking_type}><option value="BULK">Bulk</option><option value="SERIALIZED">Serialized</option></Select></Field>
            <Field label="Unit" htmlFor="ee-unit"><Input id="ee-unit" name="unit" defaultValue={e.unit} /></Field>
            <Field label="Brand" htmlFor="ee-brand"><Input id="ee-brand" name="brand" defaultValue={e.brand ?? ""} /></Field>
            <Field label="Model" htmlFor="ee-model"><Input id="ee-model" name="model" defaultValue={e.model ?? ""} /></Field>
            <Field label="Replacement value (TND)" htmlFor="ee-rv"><Input id="ee-rv" name="replacementValue" inputMode="decimal" defaultValue={String(e.replacement_value ?? 0)} /></Field>
            <Field label="Internal daily cost (TND)" htmlFor="ee-idc"><Input id="ee-idc" name="internalDailyCost" inputMode="decimal" defaultValue={e.internal_daily_cost != null ? String(e.internal_daily_cost) : ""} /></Field>
            <Field label="Weight (kg)" htmlFor="ee-w"><Input id="ee-w" name="weightKg" type="number" step="0.001" min={0} defaultValue={e.weight_kg ?? ""} /></Field>
            <Field label="Power (W)" htmlFor="ee-p"><Input id="ee-p" name="powerWatts" type="number" min={0} defaultValue={e.power_watts ?? ""} /></Field>
            <Field label="Setup (minutes)" htmlFor="ee-setup"><Input id="ee-setup" name="setupMinutes" type="number" min={0} defaultValue={e.setup_minutes} /></Field>
            <Field label="Minimum rental days" htmlFor="ee-min"><Input id="ee-min" name="minRentalDays" type="number" min={1} defaultValue={e.min_rental_days} /></Field>
            <Field label="Tags (comma separated)" htmlFor="ee-tags"><Input id="ee-tags" name="tags" defaultValue={e.tags.join(", ")} /></Field>
            <Field label="Short description" htmlFor="ee-sd" className="sm:col-span-3"><Input id="ee-sd" name="shortDescription" defaultValue={e.short_description ?? ""} /></Field>
            <Field label="Description" htmlFor="ee-desc" className="sm:col-span-3"><Textarea id="ee-desc" name="description" rows={4} defaultValue={e.description ?? ""} /></Field>
          </div>
          <div className="flex flex-wrap gap-6">
            <Checkbox name="isActive" defaultChecked={e.is_active} label="Active" />
            <Checkbox name="isRentable" defaultChecked={e.is_rentable} label="Rentable to customers" />
            <Checkbox name="isFeatured" defaultChecked={e.is_featured} label="Featured" />
            <Checkbox name="requiresOperator" defaultChecked={e.requires_operator} label="Requires an operator" />
          </div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
