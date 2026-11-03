"use client";

import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, Field, Input, Select, Textarea, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { api } from "@/lib/api-client";
import { ExpiryBadge, FormDialog, checked, opt, optNull, useOpsAction } from "@/components/operations/ui";
import { expiryState, staffHref } from "@/server/modules/operations/helpers";
import type { DirectoryEntry } from "@/components/operations/dialogs";

const VEHICLE_TYPES = ["VAN", "TRUCK", "CAR", "TRAILER", "PICKUP"] as const;
const VEHICLE_STATUSES = ["AVAILABLE", "IN_USE", "MAINTENANCE", "RETIRED"] as const;
type Paging = { total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" };

export interface VehicleRow {
  id: string; code: string; name: string; plate_number: string; vehicle_type: string; capacity_kg: number | null; capacity_m3: number | null; status: string;
  insurance_until: string | null; inspection_until: string | null; odometer_km: number | null; is_active: boolean; notes: string | null;
}

/* ───────── Vehicles ───────── */

function VehicleFields({ v }: { v?: VehicleRow }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label="Code" required htmlFor="vh-code"><Input id="vh-code" name="code" required defaultValue={v?.code ?? ""} placeholder="VH-03" /></Field>
      <Field label="Name" required htmlFor="vh-name"><Input id="vh-name" name="name" required defaultValue={v?.name ?? ""} /></Field>
      <Field label="Plate number" required htmlFor="vh-plate"><Input id="vh-plate" name="plateNumber" required defaultValue={v?.plate_number ?? ""} placeholder="220 TU 1234" /></Field>
      <Field label="Type" htmlFor="vh-type"><Select id="vh-type" name="vehicleType" defaultValue={v?.vehicle_type ?? "VAN"}>{VEHICLE_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
      <Field label="Capacity (kg)" htmlFor="vh-kg"><Input id="vh-kg" name="capacityKg" type="number" min={0} step="1" defaultValue={v?.capacity_kg != null ? String(v.capacity_kg) : ""} /></Field>
      <Field label="Capacity (m³)" htmlFor="vh-m3"><Input id="vh-m3" name="capacityM3" type="number" min={0} step="0.1" defaultValue={v?.capacity_m3 != null ? String(v.capacity_m3) : ""} /></Field>
      <Field label="Status" htmlFor="vh-status"><Select id="vh-status" name="status" defaultValue={v?.status ?? "AVAILABLE"}>{VEHICLE_STATUSES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
      <Field label="Insurance until" htmlFor="vh-ins"><Input id="vh-ins" name="insuranceUntil" type="date" defaultValue={v?.insurance_until ?? ""} /></Field>
      <Field label="Inspection until" htmlFor="vh-insp"><Input id="vh-insp" name="inspectionUntil" type="date" defaultValue={v?.inspection_until ?? ""} /></Field>
      <Field label="Odometer (km)" htmlFor="vh-odo"><Input id="vh-odo" name="odometerKm" type="number" min={0} step="1" defaultValue={v?.odometer_km != null ? String(v.odometer_km) : ""} /></Field>
      <Field label="Notes" htmlFor="vh-notes" className="sm:col-span-2"><Textarea id="vh-notes" name="notes" rows={1} defaultValue={v?.notes ?? ""} /></Field>
      <Checkbox name="isActive" defaultChecked={v?.is_active ?? true} label="Active" />
    </div>
  );
}

function vehicleBody(fd: FormData) {
  const n = (k: string) => { const x = opt(fd, k); return x === undefined ? null : Number(x); };
  return {
    code: opt(fd, "code"), name: opt(fd, "name"), plateNumber: opt(fd, "plateNumber"), vehicleType: opt(fd, "vehicleType"), capacityKg: n("capacityKg"), capacityM3: n("capacityM3"),
    status: opt(fd, "status"), insuranceUntil: optNull(fd, "insuranceUntil"), inspectionUntil: optNull(fd, "inspectionUntil"), odometerKm: n("odometerKm"), notes: optNull(fd, "notes"), isActive: checked(fd, "isActive"),
  };
}

export function VehicleDialog({ vehicle }: { vehicle?: VehicleRow }) {
  return (
    <FormDialog
      trigger={vehicle ? <Button size="sm" variant="ghost" aria-label="Edit vehicle"><Pencil className="h-3.5 w-3.5" /></Button> : <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New vehicle</Button>}
      title={vehicle ? `Edit ${vehicle.code}` : "New vehicle"} size="xl" submitLabel={vehicle ? "Save" : "Create vehicle"} success={vehicle ? "Vehicle updated" : "Vehicle created"}
      onSubmit={(fd) => (vehicle ? api.patch(`/api/v1/logistics/vehicles/${vehicle.id}`, vehicleBody(fd)) : api.post("/api/v1/logistics/vehicles", vehicleBody(fd)))}
    >
      <VehicleFields v={vehicle} />
    </FormDialog>
  );
}

export function VehiclesTable({ rows, canWrite, ...paging }: Paging & { rows: VehicleRow[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  return (
    <DataTable<VehicleRow>
      {...paging}
      rows={rows}
      rowKey={(r) => r.id}
      searchPlaceholder="Search code, name or plate…"
      filters={<>
        <FilterSelect param="status" label="Status" options={VEHICLE_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
        <FilterSelect param="type" label="Type" options={VEHICLE_TYPES.map((s) => ({ value: s, label: humanize(s) }))} />
        <FilterSelect param="active" label="Active" options={[{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }]} />
      </>}
      emptyTitle="No vehicles"
      emptyDescription="Add the fleet used for deliveries and pickups."
      columns={[
        { key: "code", header: "Vehicle", sortable: true, cell: (r) => <span className="block"><span className="block font-semibold text-strong">{r.code} · {r.name}</span><span className="block font-mono text-[11px] text-muted">{r.plate_number}</span></span> },
        { key: "vehicle_type", header: "Type", sortable: true, cell: (r) => <Badge tone="neutral">{humanize(r.vehicle_type)}</Badge> },
        { key: "capacity", header: "Capacity", cell: (r) => <span className="num text-xs">{[r.capacity_kg != null ? `${Number(r.capacity_kg)} kg` : null, r.capacity_m3 != null ? `${Number(r.capacity_m3)} m³` : null].filter(Boolean).join(" · ") || "—"}</span> },
        { key: "insurance_until", header: "Insurance", sortable: true, cell: (r) => <ExpiryBadge value={r.insurance_until} /> },
        { key: "inspection_until", header: "Inspection", sortable: true, cell: (r) => <ExpiryBadge value={r.inspection_until} /> },
        { key: "odometer_km", header: "Odometer", sortable: true, align: "right", cell: (r) => <span className="num text-xs">{r.odometer_km != null ? `${r.odometer_km.toLocaleString("fr-TN")} km` : "—"}</span> },
        { key: "status", header: "Status", sortable: true, cell: (r) => <span className="flex gap-1"><Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge>{r.is_active ? null : <Badge tone="danger">Inactive</Badge>}</span> },
        ...(canWrite ? [{ key: "actions", header: "", align: "right" as const, cell: (r: VehicleRow) => (
          <span className="inline-flex gap-1">
            <VehicleDialog vehicle={r} />
            <Button size="sm" variant="ghost" aria-label="Delete vehicle" loading={busy === r.id} onClick={() => confirm(`Delete ${r.code}?`) && run(r.id, () => api.delete(`/api/v1/logistics/vehicles/${r.id}`), "Vehicle deleted")}><Trash2 className="h-3.5 w-3.5" /></Button>
          </span>
        ) }] : []),
      ]}
    />
  );
}

/* ───────── Drivers ───────── */

export interface DriverRow {
  id: string; staff_type: string; staff_id: string; license_number: string | null; license_categories: string[]; license_until: string | null; phone: string | null; is_active: boolean; notes: string | null;
  staff: { display_name: string; phone: string | null; title: string | null } | null;
}

function DriverFields({ d }: { d?: DriverRow }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Licence number" htmlFor="dr-num"><Input id="dr-num" name="licenseNumber" defaultValue={d?.license_number ?? ""} /></Field>
      <Field label="Categories" htmlFor="dr-cat" hint="Comma separated, e.g. B, C, CE"><Input id="dr-cat" name="licenseCategories" defaultValue={d?.license_categories.join(", ") ?? ""} /></Field>
      <Field label="Valid until" htmlFor="dr-until"><Input id="dr-until" name="licenseUntil" type="date" defaultValue={d?.license_until ?? ""} /></Field>
      <Field label="Phone" htmlFor="dr-phone"><Input id="dr-phone" name="phone" defaultValue={d?.phone ?? ""} /></Field>
      <Field label="Notes" htmlFor="dr-notes" className="sm:col-span-2"><Input id="dr-notes" name="notes" defaultValue={d?.notes ?? ""} /></Field>
      <Checkbox name="isActive" defaultChecked={d?.is_active ?? true} label="Active driver" />
    </div>
  );
}
const driverBody = (fd: FormData) => ({
  licenseNumber: optNull(fd, "licenseNumber"), licenseCategories: String(fd.get("licenseCategories") ?? "").split(",").map((c) => c.trim()).filter(Boolean),
  licenseUntil: optNull(fd, "licenseUntil"), phone: optNull(fd, "phone"), notes: optNull(fd, "notes"), isActive: checked(fd, "isActive"),
});

export function NewDriverDialog({ directory, existing }: { directory: DirectoryEntry[]; existing: string[] }) {
  const candidates = directory.filter((p) => p.id && p.is_active && !existing.includes(p.id));
  return (
    <FormDialog
      trigger={<Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New driver</Button>}
      title="Register a driver" size="lg" submitLabel="Register" success="Driver registered"
      onSubmit={(fd) => {
        const [staffType, staffId] = String(fd.get("who") ?? "").split(":");
        return api.post("/api/v1/logistics/drivers", { staffType, staffId, ...driverBody(fd) });
      }}
    >
      <Field label="Staff member" required htmlFor="dr-who">
        <Select id="dr-who" name="who" required defaultValue="">
          <option value="">Choose…</option>
          {candidates.map((p) => <option key={p.id} value={`${p.staff_type}:${p.id}`}>{p.display_name} — {p.staff_type === "EMPLOYEE" ? "Employee" : "Freelancer"}{p.title ? `, ${p.title}` : ""}</option>)}
        </Select>
      </Field>
      <DriverFields />
    </FormDialog>
  );
}

export function DriversTable({ rows, canWrite, ...paging }: Paging & { rows: DriverRow[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  const warn = rows.filter((r) => r.is_active && ["expired", "soon"].includes(expiryState(r.license_until))).length;
  return (
    <div className="space-y-2">
      {warn ? <p className="rounded-[12px] bg-warning-050 px-3 py-2 text-sm text-[#9A6412]">{warn} active driver licence{warn === 1 ? "" : "s"} expired or expiring within 30 days.</p> : null}
      <DataTable<DriverRow>
        {...paging}
        rows={rows}
        rowKey={(r) => r.id}
        searchPlaceholder="Search licence number or phone…"
        filters={<FilterSelect param="active" label="Active" options={[{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }]} />}
        emptyTitle="No drivers"
        emptyDescription="Register employees or freelancers who drive the fleet."
        columns={[
          { key: "name", header: "Driver", cell: (r) => <Link href={staffHref(r.staff_type, r.staff_id)} className="font-semibold text-strong hover:underline" onClick={(e) => e.stopPropagation()}>{r.staff?.display_name ?? "—"}</Link> },
          { key: "license_number", header: "Licence", sortable: true, cell: (r) => <span className="font-mono text-xs">{r.license_number ?? "—"}</span> },
          { key: "categories", header: "Categories", cell: (r) => <span className="flex gap-1">{r.license_categories.length ? r.license_categories.map((c) => <Badge key={c} tone="neutral">{c}</Badge>) : "—"}</span> },
          { key: "license_until", header: "Valid until", sortable: true, cell: (r) => <ExpiryBadge value={r.license_until} /> },
          { key: "phone", header: "Phone", cell: (r) => <span className="text-xs">{r.phone ?? r.staff?.phone ?? "—"}</span> },
          { key: "status", header: "", cell: (r) => r.is_active ? null : <Badge tone="danger">Inactive</Badge> },
          ...(canWrite ? [{ key: "actions", header: "", align: "right" as const, cell: (r: DriverRow) => (
            <span className="inline-flex gap-1">
              <FormDialog trigger={<Button size="sm" variant="ghost" aria-label="Edit driver"><Pencil className="h-3.5 w-3.5" /></Button>} title={`Edit ${r.staff?.display_name ?? "driver"}`} size="lg" success="Driver updated"
                onSubmit={(fd) => api.patch(`/api/v1/logistics/drivers/${r.id}`, driverBody(fd))}>
                <DriverFields d={r} />
              </FormDialog>
              <Button size="sm" variant="ghost" aria-label="Remove driver" loading={busy === r.id} onClick={() => confirm("Remove this driver?") && run(r.id, () => api.delete(`/api/v1/logistics/drivers/${r.id}`), "Driver removed")}><Trash2 className="h-3.5 w-3.5" /></Button>
            </span>
          ) }] : []),
        ]}
      />
    </div>
  );
}
