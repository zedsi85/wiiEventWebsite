"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, PackageCheck, ShoppingCart, UserPlus } from "lucide-react";
import { AppError } from "@wiievent/shared/errors";
import { Badge, Button, Dialog, DialogContent, EmptyState, Field, Input, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table, Textarea, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { events } from "@wiievent/validation";
import { api, errorMessage } from "@/lib/api-client";
import { dateTime, money } from "@/lib/format";
import { isoToLocalInput, localInputToIso, parseRange } from "@/components/events/lib";
import { opt, useMutate, useSuppliers } from "@/components/events/ui";

interface EquipmentReq { id: string; quantity: number; starts_at: string; ends_at: string; status: string; internal_cost: number; equipment: { id: string; sku: string; name: string; tracking_type: string } | null; warehouse: { id: string; name: string } | null }
interface StaffReq { id: string; role_title: string; headcount: number; starts_at: string; ends_at: string; budgeted_cost: number; status: string; notes: string | null }
interface SupplierReq { id: string; category: string; description: string; quantity: number; estimated_cost: number; status: string; supplier_id: string | null; supplier: { id: string; name: string } | null; purchase_order: { id: string; po_number: string; status: string; total: number } | null }
interface Assignment { id: string; staff_type: string; staff_id: string; staff_requirement_id: string | null; role_title: string; period: string; status: string; rate_kind: string | null; rate_amount: number | null; planned_cost: number }
interface Staff { id: string; staff_type: "EMPLOYEE" | "FREELANCER"; display_name: string; title: string | null; daily_rate: number | null; hourly_rate: number | null; phone: string | null }

export function RequirementsTab({ projectId, requirements, staff, currency, defaultWindow, canReserve, canAssign, canOrder }: {
  projectId: string; requirements: { equipment: EquipmentReq[]; staff: StaffReq[]; suppliers: SupplierReq[]; assignments: Assignment[] }; staff: Staff[]; currency: string;
  defaultWindow: { start: string | null; end: string | null }; canReserve: boolean; canAssign: boolean; canOrder: boolean;
}) {
  const { equipment, staff: staffReqs, suppliers, assignments } = requirements;
  if (!equipment.length && !staffReqs.length && !suppliers.length) {
    return <EmptyState title="No requirements yet" description="Equipment, crew and supplier requirements are generated from the proposal when the customer's approval is recorded." />;
  }
  return (
    <div className="space-y-4">
      <EquipmentPanel projectId={projectId} rows={equipment} currency={currency} canReserve={canReserve} />
      <StaffPanel projectId={projectId} rows={staffReqs} assignments={assignments} staff={staff} currency={currency} canAssign={canAssign} defaultWindow={defaultWindow} />
      <SupplierPanel projectId={projectId} rows={suppliers} currency={currency} canOrder={canOrder} />
    </div>
  );
}

function EquipmentPanel({ projectId, rows, currency, canReserve }: { projectId: string; rows: EquipmentReq[]; currency: string; canReserve: boolean }) {
  const { busy, run } = useMutate();
  const [selected, setSelected] = useState<string[]>([]);
  const [conflict, setConflict] = useState<string | null>(null);
  const reservable = rows.filter((r) => r.status === "REQUIRED");
  const reserve = async (ids?: string[]) => {
    setConflict(null);
    await run(async () => {
      try {
        const res = await api.post<{ data: { reserved: number } }>(`/api/v1/events/projects/${projectId}/requirements/equipment/reserve`, { requirementIds: ids });
        toast.success(`${res.data.reserved} requirement(s) reserved`);
        setSelected([]);
        return res;
      } catch (e) {
        if (e instanceof AppError && (e.code === "INSUFFICIENT_STOCK" || e.code === "ASSET_UNAVAILABLE")) { setConflict(e.message); throw new AppError(e.code, "Not enough stock for the project window — nothing was reserved"); }
        throw e;
      }
    });
  };
  return (
    <Panel>
      <PanelHeader title="Equipment" description="Reserved through the shared inventory engine for the setup → dismantling window. Conflicts with rentals are refused."
        actions={canReserve && reservable.length ? <>
          <Button size="sm" variant="secondary" disabled={!selected.length} loading={busy} onClick={() => reserve(selected)}>Reserve selected ({selected.length})</Button>
          <Button size="sm" variant="accent" leftIcon={<PackageCheck className="h-3.5 w-3.5" />} loading={busy} onClick={() => reserve()}>Reserve all</Button>
        </> : null} />
      {conflict ? (
        <div className="mx-5 mb-3 flex items-start gap-2 rounded-[14px] border border-danger-500/30 bg-danger-050 px-3 py-2 text-sm text-danger-500" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span><strong>Insufficient stock.</strong> {conflict}. Free stock (rentals, other projects) or adjust quantities, then retry. No requirement was reserved.</span>
        </div>
      ) : null}
      <PanelBody flush>
        {rows.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No equipment requirements.</p> : (
          <Table>
            <THead><tr>{canReserve ? <TH /> : null}<TH>Equipment</TH><TH align="right">Qty</TH><TH>Window</TH><TH>Warehouse</TH><TH align="right">Internal cost</TH><TH>Status</TH></tr></THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id}>
                  {canReserve ? <TD>{r.status === "REQUIRED" ? <input type="checkbox" aria-label="Select" className="h-4 w-4 accent-[var(--voltage-500)]" checked={selected.includes(r.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, r.id] : selected.filter((x) => x !== r.id))} /> : null}</TD> : null}
                  <TD><span className="font-semibold text-strong">{r.equipment?.name ?? "—"}</span><span className="block font-mono text-[11px] text-muted">{r.equipment?.sku} · {r.equipment ? humanize(r.equipment.tracking_type) : ""}</span></TD>
                  <TD align="right">{r.quantity}</TD>
                  <TD><span className="text-xs num">{dateTime(r.starts_at)} → {dateTime(r.ends_at)}</span></TD>
                  <TD>{r.warehouse?.name ?? "Default"}</TD>
                  <TD align="right">{money(r.internal_cost, currency)}</TD>
                  <TD><Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}

function AssignDialog({ projectId, req, staff, defaultWindow, onClose }: { projectId: string; req: StaffReq; staff: Staff[]; defaultWindow: { start: string | null; end: string | null }; onClose: () => void }) {
  const { busy, run } = useMutate();
  const [staffKey, setStaffKey] = useState("");
  const person = staff.find((s) => `${s.staff_type}:${s.id}` === staffKey);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Assign — ${req.role_title}`} description="Overlapping assignments and declared unavailability are refused by the database." size="lg">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          if (!person) { toast.error("Pick a staff member"); return; }
          const fd = new FormData(e.currentTarget);
          const startsAt = localInputToIso(opt(fd.get("startsAt"))); const endsAt = localInputToIso(opt(fd.get("endsAt")));
          if (!startsAt || !endsAt) { toast.error("Start and end are required"); return; }
          const r = await run(() => api.post(`/api/v1/events/projects/${projectId}/requirements/staff/${req.id}/assign`, {
            staffType: person.staff_type, staffId: person.id, startsAt, endsAt, roleTitle: opt(fd.get("roleTitle")), rateKind: fd.get("rateKind"), rateAmount: opt(fd.get("rateAmount")), status: fd.get("status"), notes: opt(fd.get("notes")),
          }), `${person.display_name} assigned`);
          if (r) onClose();
        }}>
          <Field label="Staff member" required>
            <Select value={staffKey} onChange={(e) => setStaffKey(e.target.value)}>
              <option value="">— Choose —</option>
              <optgroup label="Employees">{staff.filter((s) => s.staff_type === "EMPLOYEE").map((s) => <option key={s.id} value={`${s.staff_type}:${s.id}`}>{s.display_name}{s.title ? ` — ${s.title}` : ""}</option>)}</optgroup>
              <optgroup label="Freelancers">{staff.filter((s) => s.staff_type === "FREELANCER").map((s) => <option key={s.id} value={`${s.staff_type}:${s.id}`}>{s.display_name}{s.title ? ` — ${s.title}` : ""}</option>)}</optgroup>
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2" key={staffKey}>
            <Field label="Starts" required htmlFor="as-start"><Input id="as-start" name="startsAt" type="datetime-local" defaultValue={isoToLocalInput(req.starts_at ?? defaultWindow.start)} /></Field>
            <Field label="Ends" required htmlFor="as-end"><Input id="as-end" name="endsAt" type="datetime-local" defaultValue={isoToLocalInput(req.ends_at ?? defaultWindow.end)} /></Field>
            <Field label="Role" htmlFor="as-role"><Input id="as-role" name="roleTitle" defaultValue={req.role_title} /></Field>
            <Field label="Status" htmlFor="as-status"><Select id="as-status" name="status" defaultValue="PLANNED">{["PLANNED", "CONFIRMED"].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
            <Field label="Rate kind" htmlFor="as-rk"><Select id="as-rk" name="rateKind" defaultValue="DAILY">{events.RATE_KINDS.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
            <Field label="Rate (TND)" htmlFor="as-rate" hint={person ? `Directory: ${person.daily_rate ?? "—"} / day · ${person.hourly_rate ?? "—"} / h` : undefined}><Input id="as-rate" name="rateAmount" type="number" min={0} step="0.001" defaultValue={person?.daily_rate ?? ""} /></Field>
            <Field label="Notes" htmlFor="as-notes" className="sm:col-span-2"><Textarea id="as-notes" name="notes" rows={2} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Assign</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StaffPanel({ projectId, rows, assignments, staff, currency, canAssign, defaultWindow }: { projectId: string; rows: StaffReq[]; assignments: Assignment[]; staff: Staff[]; currency: string; canAssign: boolean; defaultWindow: { start: string | null; end: string | null } }) {
  const [assigning, setAssigning] = useState<StaffReq | null>(null);
  const staffName = (a: Assignment) => staff.find((s) => s.id === a.staff_id)?.display_name ?? `${humanize(a.staff_type)} ${a.staff_id.slice(0, 8)}`;
  const unlinked = assignments.filter((a) => !a.staff_requirement_id);
  return (
    <Panel>
      <PanelHeader title="Crew" description="Headcount per role. Requirements become fulfilled when the headcount is reached." />
      <PanelBody flush>
        {rows.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No crew requirements.</p> : (
          <ul className="divide-y divide-line">
            {rows.map((r) => {
              const asg = assignments.filter((a) => a.staff_requirement_id === r.id);
              return (
                <li key={r.id} className="px-5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-strong">{r.role_title} <span className="num font-normal text-muted">· {asg.length}/{r.headcount}</span></p>
                      <p className="text-xs text-muted num">{dateTime(r.starts_at)} → {dateTime(r.ends_at)} · budget {money(r.budgeted_cost, currency)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge>
                      {canAssign && r.status !== "CANCELLED" ? <Button size="sm" variant="secondary" leftIcon={<UserPlus className="h-3.5 w-3.5" />} onClick={() => setAssigning(r)} disabled={!staff.length}>Assign</Button> : null}
                    </div>
                  </div>
                  {asg.length ? <ul className="mt-2 space-y-1">{asg.map((a) => { const p = parseRange(a.period); return <li key={a.id} className="flex flex-wrap items-center gap-2 text-xs"><Badge tone={statusTone(a.status)}>{humanize(a.status)}</Badge><span className="text-strong">{staffName(a)}</span><span className="text-muted num">{dateTime(p.start)} → {dateTime(p.end)} · {money(a.planned_cost, currency)}</span></li>; })}</ul> : null}
                </li>
              );
            })}
          </ul>
        )}
        {unlinked.length ? (
          <div className="border-t border-line px-5 py-3">
            <p className="eyebrow mb-1">Other assignments on this project</p>
            <ul className="space-y-1">{unlinked.map((a) => { const p = parseRange(a.period); return <li key={a.id} className="text-xs"><span className="text-strong">{staffName(a)}</span> — {a.role_title} <span className="text-muted num">{dateTime(p.start)} → {dateTime(p.end)}</span></li>; })}</ul>
          </div>
        ) : null}
        {canAssign && !staff.length ? <p className="px-5 pb-4 text-xs text-muted">The staff directory is empty or not visible with your permissions.</p> : null}
      </PanelBody>
      {assigning ? <AssignDialog projectId={projectId} req={assigning} staff={staff} defaultWindow={defaultWindow} onClose={() => setAssigning(null)} /> : null}
    </Panel>
  );
}

function PurchaseOrderDialog({ projectId, req, onClose }: { projectId: string; req: SupplierReq; onClose: () => void }) {
  const suppliers = useSuppliers();
  const [supplierId, setSupplierId] = useState(req.supplier_id ?? "");
  const { busy, router } = useMutate();
  const [creating, setCreating] = useState(false);
  const create = async () => {
    if (!supplierId) { toast.error("Choose a supplier"); return; }
    setCreating(true);
    try {
      const res = await api.post<{ data: { id: string; po_number: string } }>(`/api/v1/events/projects/${projectId}/requirements/supplier/${req.id}/purchase-order`, { supplierId });
      toast.success(`Purchase order ${res.data.po_number} created`);
      onClose(); router.refresh();
    } catch (e) { toast.error(errorMessage(e)); } finally { setCreating(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Create purchase order" description={`${req.description} — a draft PO linked to the budget line.`}>
        <div className="space-y-4">
          <Field label="Supplier" required>
            <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">— Choose —</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.category ? ` — ${humanize(s.category)}` : ""}</option>)}
            </Select>
          </Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="accent" loading={creating || busy} onClick={create}>Create PO</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SupplierPanel({ projectId, rows, currency, canOrder }: { projectId: string; rows: SupplierReq[]; currency: string; canOrder: boolean }) {
  const [ordering, setOrdering] = useState<SupplierReq | null>(null);
  return (
    <Panel>
      <PanelHeader title="Suppliers" description="Catering, venue, decoration, entertainment, logistics and other subcontracted services." />
      <PanelBody flush>
        {rows.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No supplier requirements.</p> : (
          <Table>
            <THead><tr><TH>Category</TH><TH>Description</TH><TH align="right">Qty</TH><TH align="right">Estimated</TH><TH>Supplier</TH><TH>Purchase order</TH><TH>Status</TH>{canOrder ? <TH /> : null}</tr></THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id}>
                  <TD><Badge tone="neutral">{humanize(r.category)}</Badge></TD>
                  <TD className="text-strong">{r.description}</TD>
                  <TD align="right">{Number(r.quantity)}</TD>
                  <TD align="right">{money(r.estimated_cost, currency)}</TD>
                  <TD>{r.supplier?.name ?? <span className="text-neutral-400">—</span>}</TD>
                  <TD>{r.purchase_order ? <Link className="text-voltage-600 hover:underline" href={`/operations/procurement/${r.purchase_order.id}`}>{r.purchase_order.po_number}</Link> : "—"}{r.purchase_order ? <Badge tone={statusTone(r.purchase_order.status)} className="ml-2">{humanize(r.purchase_order.status)}</Badge> : null}</TD>
                  <TD><Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge></TD>
                  {canOrder ? <TD align="right">{!r.purchase_order && r.status !== "CANCELLED" ? <Button size="sm" variant="secondary" leftIcon={<ShoppingCart className="h-3.5 w-3.5" />} onClick={() => setOrdering(r)}>Create PO</Button> : null}</TD> : null}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
      {ordering ? <PurchaseOrderDialog projectId={projectId} req={ordering} onClose={() => setOrdering(null)} /> : null}
    </Panel>
  );
}
