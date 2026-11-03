"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MapPin, Pencil, Plus, Trash2, Warehouse } from "lucide-react";
import { Badge, Button, Checkbox, Dialog, DialogContent, DialogTrigger, EmptyState, Field, Input, Panel, PanelBody, PanelHeader, Select, Textarea } from "@wiievent/ui";
import { inventory as inv } from "@wiievent/validation";
import { humanize } from "@wiievent/shared/enums";
import { api } from "@/lib/api-client";
import { opt, stockErrorMessage } from "@/components/inventory/feedback";

export interface LocationRow { id: string; warehouse_id: string; parent_id: string | null; code: string; name: string | null; kind: string; is_active: boolean }
export interface WarehouseRow {
  id: string; code: string; name: string; address_line1: string | null; address_line2: string | null; city: string | null; region: string | null; postal_code: string | null; country: string;
  phone: string | null; latitude: number | null; longitude: number | null; is_default: boolean; is_active: boolean; notes: string | null; warehouse_locations: LocationRow[];
}

export function WarehouseDialog({ warehouse, trigger }: { warehouse?: WarehouseRow; trigger?: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const lat = opt(fd.get("latitude")); const lng = opt(fd.get("longitude"));
    const body = {
      code: opt(fd.get("code")), name: opt(fd.get("name")), addressLine1: opt(fd.get("addressLine1")) ?? null, addressLine2: opt(fd.get("addressLine2")) ?? null, city: opt(fd.get("city")) ?? null,
      region: opt(fd.get("region")) ?? null, postalCode: opt(fd.get("postalCode")) ?? null, country: (opt(fd.get("country")) ?? "TN").toUpperCase(), phone: opt(fd.get("phone")) ?? null,
      latitude: lat ? Number(lat) : null, longitude: lng ? Number(lng) : null, notes: opt(fd.get("notes")) ?? null, isDefault: fd.get("isDefault") === "on", isActive: fd.get("isActive") === "on",
    };
    setBusy(true); setError(null);
    try {
      if (warehouse) await api.patch(`/api/v1/warehouses/${warehouse.id}`, body);
      else await api.post("/api/v1/warehouses", body, { idempotencyKey: crypto.randomUUID() });
      toast.success(warehouse ? "Warehouse updated" : "Warehouse created"); setOpen(false); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };
  const w = warehouse;
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild>{trigger ?? <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New warehouse</Button>}</DialogTrigger>
      <DialogContent title={w ? `Edit ${w.code}` : "New warehouse"} size="lg">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Code" required htmlFor="wh-code"><Input id="wh-code" name="code" required defaultValue={w?.code ?? ""} placeholder="TUN-1" /></Field>
            <Field label="Name" required htmlFor="wh-name" className="sm:col-span-2"><Input id="wh-name" name="name" required defaultValue={w?.name ?? ""} /></Field>
            <Field label="Address" htmlFor="wh-a1" className="sm:col-span-3"><Input id="wh-a1" name="addressLine1" defaultValue={w?.address_line1 ?? ""} /></Field>
            <Field label="Address line 2" htmlFor="wh-a2" className="sm:col-span-3"><Input id="wh-a2" name="addressLine2" defaultValue={w?.address_line2 ?? ""} /></Field>
            <Field label="City" htmlFor="wh-city"><Input id="wh-city" name="city" defaultValue={w?.city ?? ""} /></Field>
            <Field label="Region" htmlFor="wh-reg"><Input id="wh-reg" name="region" defaultValue={w?.region ?? ""} /></Field>
            <Field label="Postal code" htmlFor="wh-pc"><Input id="wh-pc" name="postalCode" defaultValue={w?.postal_code ?? ""} /></Field>
            <Field label="Country" htmlFor="wh-co"><Input id="wh-co" name="country" maxLength={2} defaultValue={w?.country ?? "TN"} /></Field>
            <Field label="Phone" htmlFor="wh-ph"><Input id="wh-ph" name="phone" defaultValue={w?.phone ?? ""} /></Field>
            <div />
            <Field label="Latitude" htmlFor="wh-lat"><Input id="wh-lat" name="latitude" type="number" step="0.000001" defaultValue={w?.latitude ?? ""} /></Field>
            <Field label="Longitude" htmlFor="wh-lng"><Input id="wh-lng" name="longitude" type="number" step="0.000001" defaultValue={w?.longitude ?? ""} /></Field>
            <div />
            <Field label="Notes" htmlFor="wh-notes" className="sm:col-span-3"><Textarea id="wh-notes" name="notes" rows={2} defaultValue={w?.notes ?? ""} /></Field>
          </div>
          <div className="flex flex-wrap gap-6"><Checkbox name="isDefault" defaultChecked={w?.is_default ?? false} label="Default warehouse" /><Checkbox name="isActive" defaultChecked={w?.is_active ?? true} label="Active" /></div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>{w ? "Save" : "Create"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LocationDialog({ warehouse, location, trigger }: { warehouse: WarehouseRow; location?: LocationRow; trigger: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = { code: opt(fd.get("code")), name: opt(fd.get("name")) ?? null, kind: fd.get("kind"), parentId: opt(fd.get("parentId")) ?? null, isActive: fd.get("isActive") === "on" };
    setBusy(true); setError(null);
    try {
      if (location) await api.patch(`/api/v1/warehouses/${warehouse.id}/locations/${location.id}`, body);
      else await api.post(`/api/v1/warehouses/${warehouse.id}/locations`, body);
      toast.success(location ? "Location updated" : "Location added"); setOpen(false); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={location ? `Location ${location.code}` : `New location in ${warehouse.code}`}>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" required htmlFor="lc-code"><Input id="lc-code" name="code" required defaultValue={location?.code ?? ""} placeholder="A-01" /></Field>
            <Field label="Kind" htmlFor="lc-kind"><Select id="lc-kind" name="kind" defaultValue={location?.kind ?? "ZONE"}>{inv.LOCATION_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
            <Field label="Name" htmlFor="lc-name"><Input id="lc-name" name="name" defaultValue={location?.name ?? ""} /></Field>
            <Field label="Inside" htmlFor="lc-parent"><Select id="lc-parent" name="parentId" defaultValue={location?.parent_id ?? ""}><option value="">—</option>{warehouse.warehouse_locations.filter((l) => l.id !== location?.id).map((l) => <option key={l.id} value={l.id}>{l.code}</option>)}</Select></Field>
          </div>
          <Checkbox name="isActive" defaultChecked={location?.is_active ?? true} label="Active" />
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WarehousesList({ warehouses, stock, canWrite }: { warehouses: WarehouseRow[]; stock: Record<string, { lines: number; owned: number; onHand: number }>; canWrite: boolean }) {
  const router = useRouter();
  const removeLocation = async (w: WarehouseRow, l: LocationRow) => {
    if (!confirm(`Delete location ${l.code}? Assets stored there keep their warehouse but lose the location.`)) return;
    try { await api.delete(`/api/v1/warehouses/${w.id}/locations/${l.id}`); toast.success("Location deleted"); router.refresh(); } catch (err) { toast.error(stockErrorMessage(err)); }
  };
  if (!warehouses.length) return <EmptyState icon={<Warehouse className="h-5 w-5" />} title="No warehouses" description={canWrite ? "Create the main warehouse and mark it as default." : undefined} />;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {warehouses.map((w) => {
        const s = stock[w.id];
        const address = [w.address_line1, w.address_line2, [w.postal_code, w.city].filter(Boolean).join(" "), w.region, w.country].filter(Boolean).join(", ");
        return (
          <Panel key={w.id} className={w.is_active ? undefined : "opacity-70"}>
            <PanelHeader
              eyebrow={w.code}
              title={<span className="flex items-center gap-2">{w.name}{w.is_default ? <Badge tone="gold">Default</Badge> : null}{!w.is_active ? <Badge tone="danger">Inactive</Badge> : null}</span>}
              description={address || "No address"}
              actions={canWrite ? <WarehouseDialog warehouse={w} trigger={<Button size="sm" variant="secondary" leftIcon={<Pencil className="h-3.5 w-3.5" />}>Edit</Button>} /> : null}
            />
            <PanelBody>
              <div className="mb-4 flex flex-wrap gap-4 text-sm">
                {s ? <>
                  <span><span className="num font-semibold text-strong">{s.lines}</span> <span className="text-muted">items stocked</span></span>
                  <span><span className="num font-semibold text-strong">{s.owned}</span> <span className="text-muted">units owned</span></span>
                  <span><span className="num font-semibold text-strong">{s.onHand}</span> <span className="text-muted">on hand</span></span>
                  <Link href={`/operations/inventory?warehouseId=${w.id}`} className="text-xs font-semibold text-voltage-600 hover:underline">View stock</Link>
                </> : <span className="text-muted">No stock recorded.</span>}
                {w.phone ? <span className="text-muted">☎ {w.phone}</span> : null}
              </div>
              <div className="flex items-center justify-between">
                <p className="eyebrow">Locations ({w.warehouse_locations.length})</p>
                {canWrite ? <LocationDialog warehouse={w} trigger={<Button size="sm" variant="ghost" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add location</Button>} /> : null}
              </div>
              {w.warehouse_locations.length === 0 ? <p className="mt-2 text-sm text-muted">No locations defined.</p> : (
                <ul className="mt-2 divide-y divide-line rounded-[14px] border border-line">
                  {w.warehouse_locations.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="flex items-center gap-2 text-sm"><MapPin className="h-3.5 w-3.5 text-neutral-400" /><span className="font-mono text-xs font-semibold text-strong">{l.code}</span>{l.name ? <span className="text-muted">{l.name}</span> : null}<Badge tone="neutral">{humanize(l.kind)}</Badge>{l.parent_id ? <span className="text-[11px] text-muted">in {w.warehouse_locations.find((p) => p.id === l.parent_id)?.code}</span> : null}{!l.is_active ? <Badge tone="danger">Inactive</Badge> : null}</span>
                      {canWrite ? <span className="flex gap-1"><LocationDialog warehouse={w} location={l} trigger={<Button size="sm" variant="ghost">Edit</Button>} /><Button size="sm" variant="ghost" aria-label="Delete location" onClick={() => removeLocation(w, l)}><Trash2 className="h-3.5 w-3.5" /></Button></span> : null}
                    </li>
                  ))}
                </ul>
              )}
              {w.notes ? <p className="mt-3 whitespace-pre-wrap text-xs text-muted">{w.notes}</p> : null}
            </PanelBody>
          </Panel>
        );
      })}
    </div>
  );
}
