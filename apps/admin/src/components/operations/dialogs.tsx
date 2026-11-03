"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Plus, Truck, UserPlus } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@wiievent/ui";
import { DELIVERY_KINDS, humanize } from "@wiievent/shared/enums";
import { api } from "@/lib/api-client";
import { money } from "@/lib/format";
import { addressFrom, formatAddress, fromLocalInput } from "@/server/modules/operations/helpers";
import { FormDialog, opt } from "./ui";

export interface DirectoryEntry {
  id: string | null; staff_type: "EMPLOYEE" | "FREELANCER" | null; number: string | null; display_name: string | null; title: string | null;
  is_active: boolean | null; daily_rate: number | null; hourly_rate: number | null;
}
export interface TargetOption { id: string; label: string; status: string; startsAt: string | null; address: unknown }
export interface Targets { projects: TargetOption[]; orders: TargetOption[] }
export interface VehicleOption { id: string; code: string; name: string; plate_number: string; status: string }
export interface DriverOption { id: string; name: string; licenseUntil: string | null }

/** Project / rental order picker (one of the two). */
function TargetPicker({ targets, defaultProjectId, defaultOrderId, onAddress }: { targets: Targets; defaultProjectId?: string; defaultOrderId?: string; onAddress?: (a: unknown) => void }) {
  const [kind, setKind] = useState<"project" | "order">(defaultOrderId ? "order" : "project");
  const list = kind === "project" ? targets.projects : targets.orders;
  const pick = (id: string) => onAddress?.(list.find((t) => t.id === id)?.address ?? null);
  return (
    <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
      <Field label="Linked to" htmlFor="tg-kind">
        <Select id="tg-kind" value={kind} onChange={(e) => setKind(e.target.value as "project" | "order")}>
          <option value="project">Event project</option>
          <option value="order">Rental order</option>
        </Select>
      </Field>
      <Field label={kind === "project" ? "Event project" : "Rental order"} required htmlFor="tg-id">
        <Select key={kind} id="tg-id" name={kind === "project" ? "eventProjectId" : "rentalOrderId"} required defaultValue={kind === "project" ? defaultProjectId ?? "" : defaultOrderId ?? ""} onChange={(e) => pick(e.target.value)}>
          <option value="">Choose…</option>
          {list.map((t) => <option key={t.id} value={t.id}>{t.label} ({humanize(t.status)})</option>)}
        </Select>
      </Field>
      {list.length === 0 ? <p className="sm:col-span-2 text-xs text-muted">No open {kind === "project" ? "event projects" : "rental orders"} visible to you.</p> : null}
    </div>
  );
}

/* ───────────────────────── Assign staff ───────────────────────── */

export function AssignStaffDialog({ directory, targets, defaultStaff, trigger }: { directory: DirectoryEntry[]; targets: Targets; defaultStaff?: { type: string; id: string }; trigger?: ReactNode }) {
  const people = useMemo(() => directory.filter((d) => d.id && (d.is_active || d.id === defaultStaff?.id)), [directory, defaultStaff?.id]);
  const [who, setWho] = useState(defaultStaff ? `${defaultStaff.type}:${defaultStaff.id}` : "");
  const [rateKind, setRateKind] = useState("DAILY");
  const person = people.find((p) => `${p.staff_type}:${p.id}` === who);
  const defaultRate = rateKind === "HOURLY" ? person?.hourly_rate : person?.daily_rate;
  return (
    <FormDialog
      trigger={trigger ?? <Button variant="accent" leftIcon={<UserPlus className="h-4 w-4" />}>Assign staff</Button>}
      title="Assign staff"
      description="Overlapping assignments and leave periods are rejected by the database."
      size="lg"
      submitLabel="Assign"
      success="Staff assigned"
      onSubmit={async (fd) => {
        const [staffType, staffId] = who.split(":");
        await api.post("/api/v1/workforce/assignments", {
          staffType, staffId, roleTitle: opt(fd, "roleTitle"), startsAt: fromLocalInput(opt(fd, "startsAt")), endsAt: fromLocalInput(opt(fd, "endsAt")),
          eventProjectId: opt(fd, "eventProjectId"), rentalOrderId: opt(fd, "rentalOrderId"), rateKind, rateAmount: opt(fd, "rateAmount"), status: opt(fd, "status"), notes: opt(fd, "notes"),
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Person" required htmlFor="as-who" className="sm:col-span-2">
          <Select id="as-who" value={who} onChange={(e) => setWho(e.target.value)} required>
            <option value="">Choose a person…</option>
            <optgroup label="Employees">{people.filter((p) => p.staff_type === "EMPLOYEE").map((p) => <option key={p.id} value={`EMPLOYEE:${p.id}`}>{p.display_name}{p.title ? ` — ${p.title}` : ""}</option>)}</optgroup>
            <optgroup label="Freelancers">{people.filter((p) => p.staff_type === "FREELANCER").map((p) => <option key={p.id} value={`FREELANCER:${p.id}`}>{p.display_name}{p.title ? ` — ${p.title}` : ""}</option>)}</optgroup>
          </Select>
        </Field>
      </div>
      <TargetPicker targets={targets} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Role" required htmlFor="as-role" className="sm:col-span-2"><Input id="as-role" name="roleTitle" required maxLength={120} placeholder="Sound engineer, stage hand, driver…" /></Field>
        <Field label="Starts" required htmlFor="as-start"><Input id="as-start" name="startsAt" type="datetime-local" required /></Field>
        <Field label="Ends" required htmlFor="as-end"><Input id="as-end" name="endsAt" type="datetime-local" required /></Field>
        <Field label="Rate kind" htmlFor="as-rk">
          <Select id="as-rk" value={rateKind} onChange={(e) => setRateKind(e.target.value)}>{["DAILY", "HOURLY", "EVENT"].map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select>
        </Field>
        <Field label="Rate (TND)" htmlFor="as-rate" hint={defaultRate != null ? `Leave empty to use ${money(defaultRate)}` : "Leave empty to use the person's rate"}>
          <Input id="as-rate" name="rateAmount" inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" placeholder={defaultRate != null ? String(defaultRate) : ""} />
        </Field>
        <Field label="Status" htmlFor="as-status"><Select id="as-status" name="status" defaultValue="PLANNED"><option value="PLANNED">Planned</option><option value="CONFIRMED">Confirmed</option></Select></Field>
        <Field label="Notes" htmlFor="as-notes" className="sm:col-span-2"><Textarea id="as-notes" name="notes" rows={2} /></Field>
      </div>
    </FormDialog>
  );
}

/* ───────────────────────── Plan delivery ───────────────────────── */

export function PlanDeliveryDialog({ targets, vehicles, drivers, defaultProjectId, defaultOrderId, defaultOpen = false }: {
  targets: Targets; vehicles: VehicleOption[]; drivers: DriverOption[]; defaultProjectId?: string; defaultOrderId?: string; defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [suggested, setSuggested] = useState<string>(() => {
    const t = defaultOrderId ? targets.orders.find((o) => o.id === defaultOrderId) : defaultProjectId ? targets.projects.find((p) => p.id === defaultProjectId) : undefined;
    return formatAddress(t?.address);
  });
  const navigated = useRef(false);
  const close = (o: boolean) => {
    setOpen(o);
    // Drop ?orderId= / ?projectId= when the dialog is dismissed so a refresh does not reopen it.
    if (!o && !navigated.current && (defaultOrderId || defaultProjectId)) router.replace("/operations/logistics");
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={close}
      trigger={<Button variant="accent" leftIcon={<Truck className="h-4 w-4" />}>Plan delivery</Button>}
      title="Plan delivery"
      description="Items are copied from the order or the project's equipment requirements; a standard checklist is added. Vehicles and drivers cannot be double-booked."
      size="lg"
      submitLabel="Plan delivery"
      success="Delivery planned"
      onSubmit={async (fd) => {
        const address = addressFrom({ line1: opt(fd, "line1"), line2: opt(fd, "line2"), city: opt(fd, "city"), postalCode: opt(fd, "postalCode") });
        const res = await api.post<{ data: { id: string } }>("/api/v1/logistics/deliveries", {
          kind: opt(fd, "kind"), startsAt: fromLocalInput(opt(fd, "startsAt")), endsAt: fromLocalInput(opt(fd, "endsAt")),
          eventProjectId: opt(fd, "eventProjectId"), rentalOrderId: opt(fd, "rentalOrderId"), vehicleId: opt(fd, "vehicleId"), driverId: opt(fd, "driverId"),
          address, contactName: opt(fd, "contactName"), contactPhone: opt(fd, "contactPhone"), notes: opt(fd, "notes"),
        });
        navigated.current = true;
        router.push(`/operations/logistics/${res.data.id}`);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Kind" htmlFor="pd-kind"><Select id="pd-kind" name="kind" defaultValue="DELIVERY">{DELIVERY_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
        <Field label="Window start" required htmlFor="pd-start"><Input id="pd-start" name="startsAt" type="datetime-local" required /></Field>
        <Field label="Window end" required htmlFor="pd-end"><Input id="pd-end" name="endsAt" type="datetime-local" required /></Field>
      </div>
      <TargetPicker targets={targets} defaultProjectId={defaultProjectId} defaultOrderId={defaultOrderId} onAddress={(a) => setSuggested(formatAddress(a))} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Vehicle" htmlFor="pd-veh">
          <Select id="pd-veh" name="vehicleId" defaultValue=""><option value="">Not assigned yet</option>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.code} · {v.name} ({v.plate_number}){v.status !== "AVAILABLE" ? ` — ${humanize(v.status)}` : ""}</option>)}</Select>
        </Field>
        <Field label="Driver" htmlFor="pd-drv">
          <Select id="pd-drv" name="driverId" defaultValue=""><option value="">Not assigned yet</option>{drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        </Field>
      </div>
      <div className="rounded-[14px] border border-line p-4 space-y-3">
        <p className="eyebrow">Address</p>
        <p className="text-xs text-muted">{suggested ? <>Leave empty to use <span className="text-strong">{suggested}</span>.</> : "Leave empty to use the order delivery address or the project venue."}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Address" htmlFor="pd-l1" className="sm:col-span-3"><Input id="pd-l1" name="line1" /></Field>
          <Field label="Complement" htmlFor="pd-l2"><Input id="pd-l2" name="line2" /></Field>
          <Field label="City" htmlFor="pd-city"><Input id="pd-city" name="city" /></Field>
          <Field label="Postal code" htmlFor="pd-pc"><Input id="pd-pc" name="postalCode" /></Field>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="On-site contact" htmlFor="pd-cn"><Input id="pd-cn" name="contactName" /></Field>
        <Field label="Contact phone" htmlFor="pd-cp"><Input id="pd-cp" name="contactPhone" /></Field>
        <Field label="Notes" htmlFor="pd-notes" className="sm:col-span-2"><Textarea id="pd-notes" name="notes" rows={2} /></Field>
      </div>
    </FormDialog>
  );
}

/* ───────────────────────── New purchase order ───────────────────────── */

export interface SupplierOption { id: string; name: string; supplier_number: string; category: string | null; is_preferred: boolean; payment_terms_days: number }

export function NewPurchaseOrderDialog({ suppliers, targets, defaultSupplierId }: { suppliers: SupplierOption[]; targets: Targets; defaultSupplierId?: string }) {
  const router = useRouter();
  const [linked, setLinked] = useState<"none" | "project" | "order">("none");
  return (
    <FormDialog
      trigger={<Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New purchase order</Button>}
      title="New purchase order"
      description="Creates a DRAFT; add lines on the next screen (rate cards prefill descriptions and unit costs)."
      size="lg"
      submitLabel="Create draft"
      success="Purchase order created"
      onSubmit={async (fd) => {
        const address = addressFrom({ line1: opt(fd, "line1"), city: opt(fd, "city") });
        const res = await api.post<{ data: { id: string } }>("/api/v1/procurement/orders", {
          supplierId: opt(fd, "supplierId"), eventProjectId: linked === "project" ? opt(fd, "eventProjectId") : undefined, rentalOrderId: linked === "order" ? opt(fd, "rentalOrderId") : undefined,
          expectedDeliveryAt: fromLocalInput(opt(fd, "expectedDeliveryAt")), deliveryAddress: address, paymentTerms: opt(fd, "paymentTerms"), notes: opt(fd, "notes"),
        });
        router.push(`/operations/procurement/${res.data.id}`);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Supplier" required htmlFor="po-sup" className="sm:col-span-2">
          <Select id="po-sup" name="supplierId" required defaultValue={defaultSupplierId ?? ""}>
            <option value="">Choose a supplier…</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.is_preferred ? "★ " : ""}{s.name}{s.category ? ` — ${humanize(s.category)}` : ""}</option>)}
          </Select>
        </Field>
        <Field label="Linked to" htmlFor="po-link">
          <Select id="po-link" value={linked} onChange={(e) => setLinked(e.target.value as typeof linked)}>
            <option value="none">Nothing (stock / overhead)</option><option value="project">Event project</option><option value="order">Rental order</option>
          </Select>
        </Field>
        {linked === "project" ? (
          <Field label="Event project" required htmlFor="po-prj"><Select id="po-prj" name="eventProjectId" required defaultValue=""><option value="">Choose…</option>{targets.projects.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
        ) : linked === "order" ? (
          <Field label="Rental order" required htmlFor="po-ord"><Select id="po-ord" name="rentalOrderId" required defaultValue=""><option value="">Choose…</option>{targets.orders.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
        ) : <div />}
        <Field label="Expected delivery" htmlFor="po-exp"><Input id="po-exp" name="expectedDeliveryAt" type="datetime-local" /></Field>
        <Field label="Payment terms" htmlFor="po-terms" hint="Defaults to the supplier's terms"><Input id="po-terms" name="paymentTerms" placeholder="30 days" /></Field>
        <Field label="Delivery address" htmlFor="po-l1"><Input id="po-l1" name="line1" placeholder="Warehouse if empty" /></Field>
        <Field label="City" htmlFor="po-city"><Input id="po-city" name="city" /></Field>
        <Field label="Notes for the supplier" htmlFor="po-notes" className="sm:col-span-2"><Textarea id="po-notes" name="notes" rows={2} /></Field>
      </div>
    </FormDialog>
  );
}
