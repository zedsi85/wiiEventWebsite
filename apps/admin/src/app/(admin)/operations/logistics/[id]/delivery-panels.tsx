"use client";

import { RelativeTime } from "@/components/relative-time";
import { useRef, useState } from "react";
import { CircleCheck, Paperclip, Pencil, Plus, Trash2, TriangleAlert, Upload } from "lucide-react";
import { Badge, Button, Checkbox, Field, Input, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table, Textarea, cn } from "@wiievent/ui";
import { DELIVERY_TRANSITIONS, INCIDENT_SEVERITIES, humanize, type DeliveryStatus } from "@wiievent/shared/enums";
import { AppError } from "@wiievent/shared/errors";
import { api } from "@/lib/api-client";
import { dateTime } from "@/lib/format";
import { FormDialog, SectionEmpty, opt, optNull, opsErrorMessage, useOpsAction } from "@/components/operations/ui";
import { addressFrom, formatAddress, fromLocalInput, toLocalInput, type PostalAddress, type Range } from "@/server/modules/operations/helpers";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

const TRANSITION_LABEL: Partial<Record<DeliveryStatus, string>> = {
  LOADING: "Start loading", IN_TRANSIT: "Depart", DELIVERED: "Mark delivered", RETURNING: "Returning", RETURNED: "Back at warehouse", CANCELLED: "Cancel",
};

/* ───────── Transitions ───────── */

export function DeliveryTransitions({ id, status, canWrite }: { id: string; status: DeliveryStatus; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  if (!canWrite) return null;
  const next = DELIVERY_TRANSITIONS[status] ?? [];
  return (
    <>
      {next.map((s) => (
        <Button key={s} variant={s === "CANCELLED" ? "ghost" : "accent"} loading={busy === s}
          onClick={() => (s !== "CANCELLED" || confirm("Cancel this delivery? The vehicle and driver are released.")) && run(s, () => api.post(`/api/v1/logistics/deliveries/${id}/transition`, { status: s }), `Delivery ${humanize(s).toLowerCase()}`)}>
          {TRANSITION_LABEL[s] ?? humanize(s)}
        </Button>
      ))}
    </>
  );
}

/* ───────── Edit ───────── */

export function EditDeliveryDialog({ d, vehicles, drivers }: {
  d: { id: string; status: string; window: Range | null; vehicle_id: string | null; driver_id: string | null; address: unknown; contact_name: string | null; contact_phone: string | null; notes: string | null; cost: number; distance_km: number | null };
  vehicles: { id: string; code: string; name: string; plate_number: string }[]; drivers: { id: string; name: string }[];
}) {
  const planning = d.status === "PLANNED" || d.status === "LOADING";
  const a = (d.address ?? {}) as PostalAddress;
  return (
    <FormDialog
      trigger={<Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>Edit</Button>}
      title="Edit delivery" size="lg" success="Delivery updated"
      description={planning ? "Changing the window, vehicle or driver is checked against other deliveries." : "Window, vehicle and driver are locked once the delivery has left."}
      onSubmit={(fd) => {
        const dist = opt(fd, "distanceKm");
        return api.patch(`/api/v1/logistics/deliveries/${d.id}`, {
          ...(planning ? { startsAt: fromLocalInput(opt(fd, "startsAt")), endsAt: fromLocalInput(opt(fd, "endsAt")), vehicleId: optNull(fd, "vehicleId"), driverId: optNull(fd, "driverId") } : {}),
          address: addressFrom({ line1: opt(fd, "line1"), line2: opt(fd, "line2"), city: opt(fd, "city"), postalCode: opt(fd, "postalCode") }) ?? null,
          contactName: optNull(fd, "contactName"), contactPhone: optNull(fd, "contactPhone"), notes: optNull(fd, "notes"), cost: opt(fd, "cost") ?? "0", distanceKm: dist ? Number(dist) : null,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {planning ? <>
          <Field label="Window start" required htmlFor="ed-start"><Input id="ed-start" name="startsAt" type="datetime-local" required defaultValue={toLocalInput(d.window?.start)} /></Field>
          <Field label="Window end" required htmlFor="ed-end"><Input id="ed-end" name="endsAt" type="datetime-local" required defaultValue={toLocalInput(d.window?.end)} /></Field>
          <Field label="Vehicle" htmlFor="ed-veh"><Select id="ed-veh" name="vehicleId" defaultValue={d.vehicle_id ?? ""}><option value="">Not assigned</option>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.code} · {v.name} ({v.plate_number})</option>)}</Select></Field>
          <Field label="Driver" htmlFor="ed-drv"><Select id="ed-drv" name="driverId" defaultValue={d.driver_id ?? ""}><option value="">Not assigned</option>{drivers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
        </> : null}
        <Field label="Address" htmlFor="ed-l1" className="sm:col-span-2"><Input id="ed-l1" name="line1" defaultValue={a.line1 ?? (typeof d.address === "string" ? d.address : "")} /></Field>
        <Field label="Complement" htmlFor="ed-l2"><Input id="ed-l2" name="line2" defaultValue={a.line2 ?? ""} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="City" htmlFor="ed-city"><Input id="ed-city" name="city" defaultValue={a.city ?? ""} /></Field>
          <Field label="Postal code" htmlFor="ed-pc"><Input id="ed-pc" name="postalCode" defaultValue={a.postalCode ?? ""} /></Field>
        </div>
        <Field label="On-site contact" htmlFor="ed-cn"><Input id="ed-cn" name="contactName" defaultValue={d.contact_name ?? ""} /></Field>
        <Field label="Contact phone" htmlFor="ed-cp"><Input id="ed-cp" name="contactPhone" defaultValue={d.contact_phone ?? ""} /></Field>
        <Field label="Transport cost (TND)" htmlFor="ed-cost" hint="Booked to the project / order when delivered."><Input id="ed-cost" name="cost" inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" defaultValue={String(d.cost ?? 0)} /></Field>
        <Field label="Distance (km)" htmlFor="ed-km"><Input id="ed-km" name="distanceKm" type="number" min={0} step="0.1" defaultValue={d.distance_km != null ? String(d.distance_km) : ""} /></Field>
        <Field label="Notes" htmlFor="ed-notes" className="sm:col-span-2"><Textarea id="ed-notes" name="notes" rows={2} defaultValue={d.notes ?? ""} /></Field>
      </div>
    </FormDialog>
  );
}

/* ───────── Items ───────── */

interface Item { id: string; quantity: number; loaded: boolean; delivered: boolean; notes: string | null; equipment: { id: string; name: string; sku: string } | null; asset: { id: string; asset_tag: string } | null }

export function ItemsPanel({ deliveryId, items, canWrite }: { deliveryId: string; items: Item[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  const toggle = (it: Item, field: "loaded" | "delivered") => run(`${it.id}-${field}`, () => api.patch(`/api/v1/logistics/deliveries/${deliveryId}/items/${it.id}`, { [field]: !it[field] }));
  const loaded = items.filter((i) => i.loaded).length;
  const delivered = items.filter((i) => i.delivered).length;
  return (
    <Panel>
      <PanelHeader title="Items" description={items.length ? `${loaded}/${items.length} loaded · ${delivered}/${items.length} delivered` : undefined} />
      <PanelBody flush>
        {items.length === 0 ? <SectionEmpty>No items — the order or project had no equipment lines when the delivery was planned.</SectionEmpty> : (
          <Table>
            <THead><tr><TH>Equipment</TH><TH>Asset</TH><TH align="right">Qty</TH><TH align="center">Loaded</TH><TH align="center">Delivered</TH></tr></THead>
            <TBody>
              {items.map((it) => (
                <TR key={it.id}>
                  <TD><span className="block font-semibold text-strong">{it.equipment?.name ?? "Equipment"}</span><span className="block font-mono text-[11px] text-muted">{it.equipment?.sku}</span></TD>
                  <TD className="font-mono text-xs">{it.asset?.asset_tag ?? "—"}</TD>
                  <TD align="right" className="num">{it.quantity}</TD>
                  {(["loaded", "delivered"] as const).map((f) => (
                    <TD key={f} align="center">
                      <input type="checkbox" className="h-4 w-4 accent-[var(--voltage-500)]" aria-label={`${f} ${it.equipment?.name ?? ""}`} checked={it[f]} disabled={!canWrite || busy === `${it.id}-${f}`} onChange={() => toggle(it, f)} />
                    </TD>
                  ))}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────── Route stops ───────── */

interface Stop { id: string; sequence: number; stop_label: string; address: unknown; planned_at: string | null; arrived_at: string | null; departed_at: string | null; notes: string | null }

function StopFields({ s }: { s?: Stop }) {
  const a = (s?.address ?? {}) as PostalAddress;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Stop" required htmlFor="rs-label"><Input id="rs-label" name="stopLabel" required defaultValue={s?.stop_label ?? ""} placeholder="Warehouse, venue, supplier pickup…" /></Field>
      <Field label="Sequence" htmlFor="rs-seq" hint="Empty = next"><Input id="rs-seq" name="sequence" type="number" min={1} defaultValue={s ? String(s.sequence) : ""} /></Field>
      <Field label="Address" htmlFor="rs-l1"><Input id="rs-l1" name="line1" defaultValue={a.line1 ?? ""} /></Field>
      <Field label="City" htmlFor="rs-city"><Input id="rs-city" name="city" defaultValue={a.city ?? ""} /></Field>
      <Field label="Planned at" htmlFor="rs-plan"><Input id="rs-plan" name="plannedAt" type="datetime-local" defaultValue={toLocalInput(s?.planned_at)} /></Field>
      <Field label="Arrived at" htmlFor="rs-arr"><Input id="rs-arr" name="arrivedAt" type="datetime-local" defaultValue={toLocalInput(s?.arrived_at)} /></Field>
      <Field label="Departed at" htmlFor="rs-dep"><Input id="rs-dep" name="departedAt" type="datetime-local" defaultValue={toLocalInput(s?.departed_at)} /></Field>
      <Field label="Notes" htmlFor="rs-notes"><Input id="rs-notes" name="notes" defaultValue={s?.notes ?? ""} /></Field>
    </div>
  );
}
const stopBody = (fd: FormData) => {
  const seq = opt(fd, "sequence");
  return {
    ...(seq ? { sequence: Number(seq) } : {}), stopLabel: opt(fd, "stopLabel"), address: addressFrom({ line1: opt(fd, "line1"), city: opt(fd, "city") }) ?? null,
    plannedAt: fromLocalInput(opt(fd, "plannedAt")) ?? null, arrivedAt: fromLocalInput(opt(fd, "arrivedAt")) ?? null, departedAt: fromLocalInput(opt(fd, "departedAt")) ?? null, notes: optNull(fd, "notes"),
  };
};

export function RoutePanel({ deliveryId, stops, canWrite }: { deliveryId: string; stops: Stop[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  const url = `/api/v1/logistics/deliveries/${deliveryId}/routes`;
  return (
    <Panel>
      <PanelHeader title="Route" actions={canWrite ? (
        <FormDialog trigger={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add stop</Button>} title="New stop" size="lg" submitLabel="Add" success="Stop added" onSubmit={(fd) => api.post(url, stopBody(fd))}>
          <StopFields />
        </FormDialog>
      ) : null} />
      <PanelBody flush>
        {stops.length === 0 ? <SectionEmpty>Direct trip — no intermediate stops.</SectionEmpty> : (
          <ol className="divide-y divide-line">
            {stops.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-3 px-5 py-2.5">
                <span className="flex min-w-0 gap-3">
                  <span className="num mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink-900 text-[11px] font-semibold text-neutral-100">{s.sequence}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-strong">{s.stop_label}</span>
                    <span className="block text-xs text-muted">{formatAddress(s.address) || "—"}</span>
                    <span className="block num text-[11px] text-muted">{s.planned_at ? `planned ${dateTime(s.planned_at)}` : ""}{s.arrived_at ? ` · arrived ${dateTime(s.arrived_at)}` : ""}{s.departed_at ? ` · left ${dateTime(s.departed_at)}` : ""}</span>
                  </span>
                </span>
                {canWrite ? (
                  <span className="flex shrink-0 gap-1">
                    {!s.arrived_at ? <Button size="sm" variant="ghost" loading={busy === `arr-${s.id}`} onClick={() => run(`arr-${s.id}`, () => api.patch(`${url}/${s.id}`, { arrivedAt: new Date().toISOString() }), "Arrival recorded")}>Arrived</Button> : null}
                    <FormDialog trigger={<Button size="sm" variant="ghost" aria-label="Edit stop"><Pencil className="h-3.5 w-3.5" /></Button>} title="Edit stop" size="lg" success="Stop updated" onSubmit={(fd) => api.patch(`${url}/${s.id}`, stopBody(fd))}>
                      <StopFields s={s} />
                    </FormDialog>
                    <Button size="sm" variant="ghost" aria-label="Delete stop" loading={busy === s.id} onClick={() => confirm("Delete this stop?") && run(s.id, () => api.delete(`${url}/${s.id}`), "Stop deleted")}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────── Checklist ───────── */

interface ChecklistItem { id: string; stage: string; label: string; is_done: boolean; done_at: string | null }

export function ChecklistPanel({ deliveryId, items, canWrite }: { deliveryId: string; items: ChecklistItem[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  const done = items.filter((i) => i.is_done).length;
  const stages = [...new Set(items.map((i) => i.stage))];
  return (
    <Panel>
      <PanelHeader title="Checklist" description={`${done}/${items.length} done`} />
      <PanelBody>
        {items.length === 0 ? <p className="text-sm text-muted">No checklist.</p> : (
          <div className="space-y-3">
            {stages.map((st) => (
              <div key={st}>
                <p className="eyebrow mb-1">{humanize(st)}</p>
                <ul className="space-y-1">
                  {items.filter((i) => i.stage === st).map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-2">
                      <Checkbox checked={i.is_done} disabled={!canWrite || busy === i.id} onChange={() => run(i.id, () => api.patch(`/api/v1/logistics/deliveries/${deliveryId}/checklist/${i.id}`, { isDone: !i.is_done }))}
                        label={<span className={cn("text-sm", i.is_done && "text-muted line-through")}>{i.label}</span>} />
                      {i.done_at ? <span className="num text-[11px] text-muted"><RelativeTime value={i.done_at} /></span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────── Incidents ───────── */

interface Incident { id: string; severity: string; title: string; description: string | null; occurred_at: string; resolved_at: string | null; resolution: string | null }

export function IncidentsPanel({ deliveryId, incidents, canWrite }: { deliveryId: string; incidents: Incident[]; canWrite: boolean }) {
  const url = `/api/v1/logistics/deliveries/${deliveryId}/incidents`;
  const { busy, run } = useOpsAction();
  return (
    <Panel>
      <PanelHeader title="Incidents" actions={canWrite ? (
        <FormDialog trigger={<Button size="sm" variant="secondary" leftIcon={<TriangleAlert className="h-3.5 w-3.5" />}>Report</Button>} title="Report an incident" submitLabel="Report" success="Incident reported"
          onSubmit={(fd) => api.post(url, { severity: opt(fd, "severity"), title: opt(fd, "title"), description: opt(fd, "description"), occurredAt: fromLocalInput(opt(fd, "occurredAt")) })}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title" required htmlFor="in-title" className="sm:col-span-2"><Input id="in-title" name="title" required /></Field>
            <Field label="Severity" htmlFor="in-sev"><Select id="in-sev" name="severity" defaultValue="MEDIUM">{INCIDENT_SEVERITIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
            <Field label="Occurred at" htmlFor="in-at" hint="Empty = now"><Input id="in-at" name="occurredAt" type="datetime-local" /></Field>
            <Field label="Description" htmlFor="in-desc" className="sm:col-span-2"><Textarea id="in-desc" name="description" rows={3} /></Field>
          </div>
        </FormDialog>
      ) : null} />
      <PanelBody flush>
        {incidents.length === 0 ? <SectionEmpty>No incidents.</SectionEmpty> : (
          <ul className="divide-y divide-line">
            {incidents.map((i) => (
              <li key={i.id} className="px-5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-semibold text-strong"><Badge tone={i.severity === "CRITICAL" || i.severity === "HIGH" ? "danger" : i.severity === "MEDIUM" ? "warning" : "neutral"}>{humanize(i.severity)}</Badge>{i.title}</p>
                  {i.resolved_at ? <Badge tone="success">Resolved</Badge> : canWrite ? (
                    <FormDialog trigger={<Button size="sm" variant="ghost" leftIcon={<CircleCheck className="h-3.5 w-3.5" />}>Resolve</Button>} title="Resolve incident" size="sm" submitLabel="Resolve" success="Incident resolved"
                      onSubmit={(fd) => api.patch(`${url}/${i.id}`, { resolved: true, resolution: opt(fd, "resolution") })}>
                      <Field label="Resolution" required htmlFor={`res-${i.id}`}><Textarea id={`res-${i.id}`} name="resolution" rows={3} required /></Field>
                    </FormDialog>
                  ) : null}
                </div>
                {i.description ? <p className="mt-1 text-xs text-body">{i.description}</p> : null}
                <p className="mt-1 num text-[11px] text-muted">{dateTime(i.occurred_at)}{i.resolved_at ? ` · resolved ${dateTime(i.resolved_at)}` : ""}</p>
                {i.resolution ? <p className="mt-1 rounded-[10px] bg-sunken px-2 py-1 text-xs">{i.resolution}</p> : null}
                {i.resolved_at && canWrite ? <button type="button" className="mt-1 text-[11px] text-muted hover:text-strong" disabled={busy === i.id} onClick={() => run(i.id, () => api.patch(`${url}/${i.id}`, { resolved: false }), "Incident reopened")}>Reopen</button> : null}
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────── Proof of delivery ───────── */

export interface Proof { path: string; name: string; mime: string; size: number; kind: "PHOTO" | "SIGNATURE"; uploadedAt: string; url: string | null }

export function ProofPanel({ deliveryId, proofs, canWrite }: { deliveryId: string; proofs: Proof[]; canWrite: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<"PHOTO" | "SIGNATURE">("PHOTO");
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) { toast.error("File is larger than 10 MB"); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file); fd.set("kind", kind);
      const res = await fetch(`/api/v1/logistics/deliveries/${deliveryId}/proof`, { method: "POST", body: fd, credentials: "same-origin" });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: unknown } } | null;
        throw new AppError((j?.error?.code as never) ?? "INTERNAL_ERROR", j?.error?.message ?? `Upload failed (${res.status})`, j?.error?.details);
      }
      toast.success(kind === "SIGNATURE" ? "Signed note uploaded" : "Photo uploaded");
      router.refresh();
    } catch (e) {
      toast.error(opsErrorMessage(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <Panel>
      <PanelHeader title="Proof of delivery" description="Photos or the signed delivery note (PNG, JPEG, WebP or PDF, 10 MB max). Stored privately." actions={canWrite ? (
        <span className="flex items-center gap-2">
          <Select value={kind} onChange={(e) => setKind(e.target.value as "PHOTO" | "SIGNATURE")} className="h-9 w-36 text-xs" aria-label="Proof type"><option value="PHOTO">Photo</option><option value="SIGNATURE">Signed note</option></Select>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          <Button size="sm" variant="secondary" loading={busy} leftIcon={<Upload className="h-3.5 w-3.5" />} onClick={() => input.current?.click()}>Upload</Button>
        </span>
      ) : null} />
      <PanelBody>
        {proofs.length === 0 ? <p className="text-sm text-muted">No proof uploaded yet.</p> : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {proofs.map((p) => (
              <li key={p.path} className="overflow-hidden rounded-[12px] border border-line">
                {p.url && p.mime.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <a href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt={p.name} className="h-32 w-full object-cover" /></a>
                ) : null}
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 truncate font-semibold text-strong"><Paperclip className="h-3 w-3 shrink-0" />{p.name}</span>
                    <span className="text-muted">{p.kind === "SIGNATURE" ? "Signed note" : "Photo"} · <RelativeTime value={p.uploadedAt} /></span>
                  </span>
                  {p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="shrink-0 font-semibold text-voltage-600 hover:underline">Open</a> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}

