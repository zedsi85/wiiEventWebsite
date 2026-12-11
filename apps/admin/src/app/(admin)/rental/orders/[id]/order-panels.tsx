"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { nanoid } from "nanoid";
import { CheckCircle2, ClipboardCheck, Download, FileText, PackageCheck, PackageOpen, Play, Receipt, Truck, Undo2, Wallet, XCircle } from "lucide-react";
import {
  Badge, Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Menu, MenuContent, MenuItem, MenuTrigger, Panel, PanelBody, PanelHeader, Select,
  TBody, TD, TH, THead, TR, Table, Textarea, statusTone,
} from "@wiievent/ui";
import { ASSET_CONDITIONS, PAYMENT_METHODS, humanize } from "@wiievent/shared/enums";
import { AppError } from "@wiievent/shared/errors";
import { api, errorMessage } from "@/lib/api-client";
import { dateTime, money } from "@/lib/format";
import { NumberInput, ReasonDialog, openSignedUrl, useAction } from "@/components/rental/shared";
import { insufficientLines, orderActions, type InsufficientLine } from "@/components/rental/utils";
import { NewIncidentButton, ResolveIncidentButton } from "@/components/rental/incident-dialogs";

/* ───────────────────────── Workflow actions ───────────────────────── */

export interface OrderPerms {
  write: boolean; confirm: boolean; dispatch: boolean; ret: boolean; cancel: boolean; incidents: boolean; deposits: boolean; invoices: boolean;
}

export function OrderActions({ order, perms }: { order: { id: string; status: string; number: string; hasPickList: boolean }; perms: OrderPerms }) {
  const { busy, run, router } = useAction();
  const [shortage, setShortage] = useState<{ message: string; lines: InsufficientLine[] } | null>(null);
  const base = `/api/v1/rental-orders/${order.id}`;
  const acts = orderActions(order.status);
  const transition = (status: string, msg: string) => run(status, () => api.post(`${base}/transition`, { status }), msg);

  const confirm = async () => {
    try {
      await api.post(`${base}/confirm`);
      toast.success("Order confirmed — stock reserved");
      router.refresh();
    } catch (e) {
      if (e instanceof AppError && e.code === "INSUFFICIENT_STOCK") setShortage({ message: e.message, lines: insufficientLines(e.details) });
      else toast.error(errorMessage(e));
    }
  };
  const invoice = (kind: "DEPOSIT" | "FINAL") => run(`inv-${kind}`, () => api.post<{ data: { id: string; url: string } }>(`${base}/invoices`, { kind }, { idempotencyKey: nanoid() }), (r) => {
    router.push(r.data.url);
    return `${humanize(kind)} invoice created (draft)`;
  });

  return (
    <>
      {order.hasPickList && (perms.dispatch || perms.write) ? (
        <Button variant="secondary" leftIcon={<Download className="h-4 w-4" />} onClick={async () => { try { await openSignedUrl(`${base}/pick-list/pdf`); } catch (e) { toast.error(errorMessage(e)); } }}>Pick list</Button>
      ) : null}
      {perms.invoices && !["DRAFT", "CANCELLED"].includes(order.status) ? (
        <Menu>
          <MenuTrigger asChild><Button variant="secondary" leftIcon={<Receipt className="h-4 w-4" />} loading={busy?.startsWith("inv-")}>Invoice ▾</Button></MenuTrigger>
          <MenuContent>
            <MenuItem onSelect={() => invoice("DEPOSIT")}>Deposit invoice (acompte)</MenuItem>
            <MenuItem onSelect={() => invoice("FINAL")}>Final invoice (lines + charges − deposits)</MenuItem>
          </MenuContent>
        </Menu>
      ) : null}
      {acts.includes("cancel") && perms.cancel ? <ReasonDialog label="Cancel" title="Cancel order" description="Reservations are released and open allocations cancelled." variant="danger" icon={<XCircle className="h-4 w-4" />} confirmLabel="Cancel order" onSubmit={(reason) => run("cancel", () => api.post(`${base}/transition`, { status: "CANCELLED", reason }), "Order cancelled")} /> : null}
      {acts.includes("confirm") && perms.confirm ? <Button variant="accent" leftIcon={<CheckCircle2 className="h-4 w-4" />} onClick={confirm}>Confirm & reserve</Button> : null}
      {acts.includes("prepare") && perms.dispatch ? <Button variant="accent" leftIcon={<ClipboardCheck className="h-4 w-4" />} loading={busy === "PREPARING"} onClick={() => transition("PREPARING", "Preparation started — pick list ready")}>Prepare</Button> : null}
      {acts.includes("dispatch") && perms.dispatch ? <Button variant="accent" leftIcon={<Truck className="h-4 w-4" />} loading={busy === "DISPATCHED"} onClick={() => transition("DISPATCHED", "Order dispatched")}>Dispatch</Button> : null}
      {acts.includes("activate") && (perms.dispatch || perms.write) ? <Button variant="primary" leftIcon={<Play className="h-4 w-4" />} loading={busy === "ACTIVE"} onClick={() => transition("ACTIVE", "Order active — equipment with the customer")}>Activate</Button> : null}
      {acts.includes("openReturn") && perms.ret ? <OpenReturnDialog orderId={order.id} /> : null}
      {acts.includes("complete") && (perms.ret || perms.write) ? <Button variant="primary" leftIcon={<PackageCheck className="h-4 w-4" />} loading={busy === "COMPLETED"} onClick={() => transition("COMPLETED", "Order completed")}>Complete</Button> : null}

      <Dialog open={Boolean(shortage)} onOpenChange={(o) => !o && setShortage(null)}>
        <DialogContent title="Insufficient stock" description="Nothing was reserved. Adjust quantities on a new quotation version, change the period, or source the shortfall." size="sm">
          <p className="mb-3 text-sm text-danger-500">{shortage?.message}</p>
          {shortage?.lines.length ? (
            <ul className="divide-y divide-line rounded-[14px] border border-line">
              {shortage.lines.map((l) => (
                <li key={l.equipmentId} className="flex items-center justify-between px-3 py-2 text-sm"><span className="font-semibold text-strong">{l.name ?? l.equipmentId}</span><span className="num">requested {l.requested} · available <span className="font-bold text-danger-500">{l.available}</span></span></li>
              ))}
            </ul>
          ) : null}
          <div className="mt-4 flex justify-end"><Button variant="secondary" onClick={() => setShortage(null)}>Close</Button></div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function OpenReturnDialog({ orderId }: { orderId: string }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    await run("return", () => api.post(`/api/v1/rental-orders/${orderId}/returns`, { returnedByName: name.trim() || undefined, notes: notes.trim() || undefined }), () => { setOpen(false); return "Return opened — inspect each allocation below"; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="accent" leftIcon={<Undo2 className="h-4 w-4" />}>Receive return</Button></DialogTrigger>
      <DialogContent title="Receive return" description="Opens the return record (late days are computed against the due date)." size="sm">
        <div className="space-y-4">
          <Field label="Returned by" htmlFor="or-name"><Input id="or-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer / driver name" /></Field>
          <Field label="Notes" htmlFor="or-notes"><Textarea id="or-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="accent" loading={busy} onClick={submit}>Open return</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Pick list & checkout ───────────────────────── */

export interface PickLine {
  lineId: string; equipmentId: string; sku: string; name: string; trackingType: "BULK" | "SERIALIZED"; quantity: number; reservedQuantity: number; dispatchedQuantity: number; returnedQuantity: number;
  reservations: { id: string; quantity: number; status: string; assetId: string | null; assetTag: string | null; allocated: number }[];
  availableAssets: { id: string; assetTag: string; location: string | null }[];
  onHand: number | null;
}

export function PickListPanel({ orderId, status, lines, checkout, canCheckout }: { orderId: string; status: string; lines: PickLine[]; checkout: { checkout_number: string; status: string } | null; canCheckout: boolean }) {
  const preparing = status === "PREPARING";
  return (
    <Panel>
      <PanelHeader
        title="Pick list"
        description={preparing ? "Check out each reservation; serialized units are bound to a physical asset." : "Reservations and what has left the warehouse."}
        actions={checkout ? <Badge tone={statusTone(checkout.status)}>{checkout.checkout_number} · {humanize(checkout.status)}</Badge> : null}
      />
      <PanelBody flush>
        <Table>
          <THead><tr><TH>Item</TH><TH align="right">Ordered</TH><TH align="right">On hand</TH><TH>Reservations</TH></tr></THead>
          <TBody>
            {lines.map((l) => (
              <TR key={l.lineId}>
                <TD><span className="block font-semibold text-strong">{l.name}</span><span className="font-mono text-[11px] text-muted">{l.sku}{l.trackingType === "SERIALIZED" ? " · serialized" : ""}</span></TD>
                <TD align="right" className="num">{Number(l.quantity)}</TD>
                <TD align="right" className="num">{l.onHand ?? 0}</TD>
                <TD>
                  {l.reservations.length === 0 ? <span className="text-xs text-muted">Not reserved</span> : (
                    <ul className="space-y-1.5">
                      {l.reservations.map((r) => {
                        const remaining = r.quantity - Number(r.allocated);
                        return (
                          <li key={r.id} className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="num">{r.allocated}/{r.quantity} out</span>
                            {r.assetTag ? <Badge tone="gold">{r.assetTag}</Badge> : null}
                            <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge>
                            {preparing && canCheckout && remaining > 0 ? <CheckoutDialog orderId={orderId} line={l} reservation={r} remaining={remaining} /> : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </PanelBody>
    </Panel>
  );
}

function CheckoutDialog({ orderId, line, reservation, remaining }: { orderId: string; line: PickLine; reservation: PickLine["reservations"][number]; remaining: number }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(String(remaining));
  const [asset, setAsset] = useState(reservation.assetId ?? line.availableAssets[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const serialized = line.trackingType === "SERIALIZED";
  const submit = async () => {
    setBusy(true);
    await run("checkout", () => api.post(`/api/v1/rental-orders/${orderId}/checkout`, { reservationId: reservation.id, quantity: serialized ? 1 : Number(qty), assetId: serialized ? asset || undefined : undefined }), () => { setOpen(false); return `${line.name} checked out`; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="secondary" leftIcon={<PackageOpen className="h-3.5 w-3.5" />}>Check out</Button></DialogTrigger>
      <DialogContent title={`Check out — ${line.name}`} description="Creates the allocation and the CHECKOUT stock movement." size="sm">
        <div className="space-y-4">
          {serialized ? (
            reservation.assetId ? <p className="text-sm">Bound asset: <Badge tone="gold">{reservation.assetTag}</Badge></p> : (
              <Field label="Asset" required htmlFor="co-asset" hint={line.availableAssets.length ? undefined : "No free asset in stock for this period"}>
                <Select id="co-asset" value={asset} onChange={(e) => setAsset(e.target.value)}>
                  {line.availableAssets.map((a) => <option key={a.id} value={a.id}>{a.assetTag}{a.location ? ` · ${a.location}` : ""}</option>)}
                </Select>
              </Field>
            )
          ) : (
            <Field label="Quantity" required htmlFor="co-qty" hint={`${remaining} remaining on this reservation · ${line.onHand ?? 0} on hand`}><NumberInput id="co-qty" min={1} max={remaining} step={1} value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
          )}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={busy} disabled={serialized ? !(asset || reservation.assetId) : !(Number(qty) > 0)} onClick={submit}>Check out</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Returns & inspection ───────────────────────── */

export interface ReturnRow { id: string; status: string; received_at: string | null; late_days: number; late_fee: number | null; damage_charges: number; missing_charges: number; notes: string | null; equipment_return_id: string | null }
export interface AllocationRow { id: string; equipmentName: string; assetTag: string | null; quantity: number; quantityReturned: number; status: string; checkedOutAt: string | null }
export interface InspectionRow { id: string; return_id: string | null; allocation_id: string | null; quantity_ok: number; quantity_damaged: number; quantity_missing: number; result: string; condition: string | null; damage_description: string | null; charge_amount: number | null; inspected_at: string }

export function ReturnsPanel({ orderId, currency, returns, allocations, inspections, canReturn }: { orderId: string; currency: string; returns: ReturnRow[]; allocations: AllocationRow[]; inspections: InspectionRow[]; canReturn: boolean }) {
  const { busy, run } = useAction();
  const open = returns.find((r) => r.status === "RECEIVED");
  const out = allocations.filter((a) => a.status === "CHECKED_OUT");
  const allocName = new Map(allocations.map((a) => [a.id, `${a.equipmentName}${a.assetTag ? ` · ${a.assetTag}` : ""}`]));
  return (
    <Panel>
      <PanelHeader
        title="Returns & inspection"
        description={open ? "Inspect every checked-out allocation, then finalize to compute charges and incidents." : returns.length ? undefined : "No return recorded yet."}
        actions={open && canReturn ? <Button size="sm" variant="primary" loading={busy === "finalize"} onClick={() => run("finalize", () => api.post(`/api/v1/rental-orders/${orderId}/returns/${open.id}/finalize`), "Return finalized — charges and incidents recorded")}>Finalize return</Button> : null}
      />
      <PanelBody className="space-y-4">
        {returns.length ? (
          <ul className="divide-y divide-line rounded-[14px] border border-line">
            {returns.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="flex items-center gap-2"><Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge><span className="text-xs text-muted">{dateTime(r.received_at)}</span>{r.late_days > 0 ? <Badge tone="danger">{r.late_days} day(s) late</Badge> : null}</span>
                <span className="num text-xs text-muted">{r.late_fee === null ? "" : `late fee ${money(r.late_fee, currency)} · `}damage {money(r.damage_charges, currency)} · missing {money(r.missing_charges, currency)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {open ? (
          out.length ? (
            <Table>
              <THead><tr><TH>Allocation</TH><TH align="right">Out</TH><TH align="right">Returned</TH><TH /></tr></THead>
              <TBody>
                {out.map((a) => (
                  <TR key={a.id}>
                    <TD><span className="font-semibold text-strong">{a.equipmentName}</span>{a.assetTag ? <Badge tone="gold" className="ml-2">{a.assetTag}</Badge> : null}</TD>
                    <TD align="right" className="num">{a.quantity}</TD>
                    <TD align="right" className="num">{a.quantityReturned}</TD>
                    <TD align="right">{canReturn ? <InspectDialog orderId={orderId} returnId={open.id} allocation={a} /> : null}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : <p className="text-sm text-muted">Every allocation has been inspected. Finalize the return to roll up charges.</p>
        ) : null}
        {inspections.length ? (
          <div>
            <p className="eyebrow mb-2">Inspections</p>
            <ul className="space-y-1.5 text-xs">
              {inspections.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-sunken px-3 py-2">
                  <span><span className="font-semibold text-strong">{allocName.get(i.allocation_id ?? "") ?? "Allocation"}</span> — ok {i.quantity_ok} · damaged {i.quantity_damaged} · missing {i.quantity_missing}{i.damage_description ? ` · ${i.damage_description}` : ""}</span>
                  <span className="flex items-center gap-2">{i.charge_amount ? <span className="num">{money(i.charge_amount, currency)}</span> : null}<Badge tone={statusTone(i.result)}>{humanize(i.result)}</Badge></span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </PanelBody>
    </Panel>
  );
}

function InspectDialog({ orderId, returnId, allocation }: { orderId: string; returnId: string; allocation: AllocationRow }) {
  const { run } = useAction();
  const remaining = allocation.quantity - allocation.quantityReturned;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ ok: String(remaining), damaged: "0", missing: "0", condition: "", description: "", repair: "", charge: false, amount: "" });
  const total = Number(f.ok || 0) + Number(f.damaged || 0) + Number(f.missing || 0);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((c) => ({ ...c, [k]: e.target.value }));
  const submit = async () => {
    setBusy(true);
    await run("inspect", () => api.post(`/api/v1/rental-orders/${orderId}/returns/${returnId}/inspect`, {
      allocationId: allocation.id, quantityOk: Number(f.ok || 0), quantityDamaged: Number(f.damaged || 0), quantityMissing: Number(f.missing || 0),
      condition: f.condition || undefined, damageDescription: f.description.trim() || undefined, repairCostEstimate: f.repair || undefined,
      chargeToCustomer: f.charge, chargeAmount: f.charge && f.amount ? f.amount : undefined,
    }), () => { setOpen(false); return "Inspection recorded"; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="secondary">Inspect</Button></DialogTrigger>
      <DialogContent title="Inspect returned equipment" description={`${allocation.equipmentName}${allocation.assetTag ? ` · ${allocation.assetTag}` : ""} — ${remaining} unit(s) to inspect. Good units go back on hand, damaged go to maintenance, missing are written off.`}>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="OK" htmlFor="in-ok"><NumberInput id="in-ok" min={0} step={1} value={f.ok} onChange={set("ok")} /></Field>
            <Field label="Damaged" htmlFor="in-dmg"><NumberInput id="in-dmg" min={0} step={1} value={f.damaged} onChange={set("damaged")} /></Field>
            <Field label="Missing" htmlFor="in-miss"><NumberInput id="in-miss" min={0} step={1} value={f.missing} onChange={set("missing")} /></Field>
          </div>
          {total > remaining ? <p className="text-xs text-danger-500">Only {remaining} unit(s) remain out.</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Condition" htmlFor="in-cond"><Select id="in-cond" value={f.condition} onChange={set("condition")}><option value="">Unchanged</option>{ASSET_CONDITIONS.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></Field>
            <Field label="Repair estimate (TND)" htmlFor="in-rep"><NumberInput id="in-rep" min={0} value={f.repair} onChange={set("repair")} /></Field>
          </div>
          <Field label="Damage description" htmlFor="in-desc"><Textarea id="in-desc" rows={2} value={f.description} onChange={set("description")} /></Field>
          <Checkbox checked={f.charge} onChange={(e) => setF((c) => ({ ...c, charge: e.target.checked }))} label="Charge the customer" />
          {f.charge ? <Field label="Charge amount (TND)" htmlFor="in-amt" hint="Missing units default to the replacement value when empty"><NumberInput id="in-amt" min={0} value={f.amount} onChange={set("amount")} /></Field> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={busy} disabled={total <= 0 || total > remaining} onClick={submit}>Record inspection</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Incidents ───────────────────────── */

export interface IncidentRow { id: string; type: string; severity: string; title: string; description: string | null; quantity: number | null; charge_amount: number | null; charge_to_customer: boolean; invoiced: boolean; resolved_at: string | null; resolution: string | null; occurred_at: string }

export function IncidentsPanel({ orderId, currency, incidents, lines, canWrite }: { orderId: string; currency: string; incidents: IncidentRow[]; lines: { id: string; description: string }[]; canWrite: boolean }) {
  return (
    <Panel>
      <PanelHeader title="Incidents" actions={canWrite ? <NewIncidentButton orderId={orderId} lines={lines} /> : null} />
      <PanelBody flush>
        {incidents.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No incidents.</p> : (
          <ul className="divide-y divide-line">
            {incidents.map((i) => (
              <li key={i.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-strong">{i.title}<Badge tone="neutral">{humanize(i.type)}</Badge><Badge tone={i.severity === "CRITICAL" || i.severity === "HIGH" ? "danger" : i.severity === "MEDIUM" ? "warning" : "neutral"}>{humanize(i.severity)}</Badge></p>
                  <p className="text-xs text-muted">{dateTime(i.occurred_at)}{i.quantity ? ` · ${i.quantity} unit(s)` : ""}{i.description ? ` · ${i.description}` : ""}</p>
                  {i.resolved_at ? <p className="mt-1 text-xs text-[#1E8A5B]">Resolved {dateTime(i.resolved_at)}{i.resolution ? ` — ${i.resolution}` : ""}</p> : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {i.charge_amount === null ? null : i.charge_to_customer && Number(i.charge_amount) > 0 ? <span className="num text-sm font-semibold">{money(i.charge_amount, currency)}</span> : <span className="text-xs text-muted">Not charged</span>}
                  {i.invoiced ? <Badge tone="success">Invoiced</Badge> : null}
                  {canWrite && !i.resolved_at ? <ResolveIncidentButton orderId={orderId} incident={i} /> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────────────────────── Deposit ───────────────────────── */

export interface DepositRow { id: string; amount: number | null; currency: string; status: string; method: string | null; received_at: string | null; retained_amount: number | null; refunded_amount: number | null; settled_at: string | null; reason: string | null }

export function DepositPanel({ orderId, currency, required, deposits, canWrite, showAmounts = true }: { orderId: string; currency: string; required: number; deposits: DepositRow[]; canWrite: boolean; showAmounts?: boolean }) {
  const pending = deposits.find((d) => d.status === "PENDING");
  const held = deposits.find((d) => d.status === "HELD");
  return (
    <Panel>
      <PanelHeader title="Security deposit" actions={<Wallet className="h-4 w-4 text-muted" />} />
      <PanelBody className="space-y-3">
        {Number(required) <= 0 && deposits.length === 0 ? <p className="text-sm text-muted">No deposit required for this order.</p> : null}
        {deposits.map((d) => (
          <div key={d.id} className="rounded-[14px] bg-sunken p-3 text-sm">
            <div className="flex items-center justify-between">{showAmounts ? <span className="num text-lg font-bold text-strong">{money(d.amount, d.currency)}</span> : <span className="text-sm font-semibold text-strong">Deposit</span>}<Badge tone={statusTone(d.status)}>{humanize(d.status)}</Badge></div>
            <p className="mt-1 text-xs text-muted">{d.received_at ? `Received ${dateTime(d.received_at)}${d.method ? ` · ${humanize(d.method)}` : ""}` : "Awaiting payment"}</p>
            {d.settled_at ? <p className="mt-1 text-xs text-muted num">Settled {dateTime(d.settled_at)}{showAmounts ? ` · retained ${money(d.retained_amount, d.currency)} · refunded ${money(d.refunded_amount, d.currency)}` : ""}{d.reason ? ` — ${d.reason}` : ""}</p> : null}
          </div>
        ))}
        {canWrite && showAmounts && pending ? <DepositPaymentDialog orderId={orderId} amount={String(pending.amount)} currency={currency} /> : null}
        {canWrite && showAmounts && held ? <SettleDepositDialog orderId={orderId} deposit={held} /> : null}
      </PanelBody>
    </Panel>
  );
}

function DepositPaymentDialog({ orderId, amount, currency }: { orderId: string; amount: string; currency: string }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [key] = useState(() => nanoid());
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => String(fd.get(k) ?? "").trim();
    setBusy(true);
    await run("deposit", () => api.post(`/api/v1/rental-orders/${orderId}/deposit/payment`, { amount: s("amount"), method: s("method"), reference: s("reference") || undefined, notes: s("notes") || undefined }, { idempotencyKey: key }), () => { setOpen(false); return "Deposit recorded — now held"; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="primary" className="w-full">Record deposit received</Button></DialogTrigger>
      <DialogContent title="Record deposit" description={`Expected ${amount} ${currency}. Recorded as an inbound payment linked to the deposit.`} size="sm">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Amount" required htmlFor="dp-amt"><NumberInput id="dp-amt" name="amount" min={0} defaultValue={amount} required /></Field>
          <Field label="Method" htmlFor="dp-method"><Select id="dp-method" name="method" defaultValue="BANK_TRANSFER">{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select></Field>
          <Field label="Reference" htmlFor="dp-ref"><Input id="dp-ref" name="reference" placeholder="Cheque / transfer reference" /></Field>
          <Field label="Notes" htmlFor="dp-notes"><Input id="dp-notes" name="notes" /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Record</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SettleDepositDialog({ orderId, deposit }: { orderId: string; deposit: DepositRow }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retain, setRetain] = useState("0");
  const refund = Math.max(0, Number(deposit.amount) - Number(retain || 0));
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    await run("settle", () => api.post(`/api/v1/rental-orders/${orderId}/deposit/settle`, { retainAmount: retain || "0", reason: String(fd.get("reason") ?? "").trim() || undefined, refundMethod: fd.get("refundMethod") }), () => { setOpen(false); return "Deposit settled"; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="secondary" className="w-full">Settle deposit</Button></DialogTrigger>
      <DialogContent title="Settle deposit" description="What you keep (damages, late fees) is deducted from the final invoice: issue that invoice first and keep at most what is still due on it. The remainder is refunded as an outbound payment." size="sm">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Retain (TND)" htmlFor="sd-ret" hint={`Refund: ${money(refund, deposit.currency)}`}><NumberInput id="sd-ret" min={0} max={Number(deposit.amount)} value={retain} onChange={(e) => setRetain(e.target.value)} /></Field>
          <Field label="Reason" htmlFor="sd-reason"><Input id="sd-reason" name="reason" /></Field>
          <Field label="Refund method" htmlFor="sd-method"><Select id="sd-method" name="refundMethod" defaultValue="BANK_TRANSFER">{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="primary" loading={busy} disabled={Number(retain) > Number(deposit.amount)}>Settle</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Notes ───────────────────────── */

export function OrderNotes({ orderId, notes, internalNotes, canWrite }: { orderId: string; notes: string | null; internalNotes: string | null; canWrite: boolean }) {
  const router = useRouter();
  const [n, setN] = useState(notes ?? "");
  const [i, setI] = useState(internalNotes ?? "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await api.patch(`/api/v1/rental-orders/${orderId}`, { notes: n.trim() || null, internalNotes: i.trim() || null }); toast.success("Notes saved"); router.refresh(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Panel>
      <PanelHeader title="Notes" actions={<FileText className="h-4 w-4 text-muted" />} />
      <PanelBody className="space-y-3">
        <Field label="Order notes" htmlFor="on-notes"><Textarea id="on-notes" rows={3} value={n} disabled={!canWrite} onChange={(e) => setN(e.target.value)} /></Field>
        <Field label="Internal notes" htmlFor="on-int"><Textarea id="on-int" rows={3} value={i} disabled={!canWrite} onChange={(e) => setI(e.target.value)} /></Field>
        {canWrite ? <div className="flex justify-end"><Button size="sm" variant="primary" loading={busy} disabled={n === (notes ?? "") && i === (internalNotes ?? "")} onClick={save}>Save notes</Button></div> : null}
      </PanelBody>
    </Panel>
  );
}
