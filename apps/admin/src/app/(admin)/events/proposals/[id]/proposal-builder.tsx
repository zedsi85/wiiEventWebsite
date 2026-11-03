"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Copy, Download, Lock, Pencil, Plus, Send, Trash2, XCircle } from "lucide-react";
import {
  Badge, Button, Checkbox, Dialog, DialogContent, Field, Input, PageHeader, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table, Textarea, cn, statusTone,
} from "@wiievent/ui";
import { PROPOSAL_ITEM_CATEGORIES, humanize } from "@wiievent/shared/enums";
import { computeLine } from "@wiievent/shared/money";
import { events } from "@wiievent/validation";
import { api, errorMessage } from "@/lib/api-client";
import { date, dateTime, money, percent } from "@/lib/format";
import { EquipmentPicker, PersonSelect, ReasonDialog, opt, useMutate, useSuppliers, type EquipmentOption, type PersonOption } from "@/components/events/ui";

interface Version {
  id: string; version_number: number; status: "DRAFT" | "ISSUED" | "SUPERSEDED"; summary: string | null; subtotal: number; discount_total: number; net_total: number; tax_total: number; total: number;
  total_cost: number; expected_profit: number; expected_margin_percent: number; issued_at: string | null;
}
interface Section { id: string; title: string; description: string | null; sort_order: number }
interface Item {
  id: string; section_id: string | null; category: string; description: string; equipment_id: string | null; supplier_id: string | null; staff_role: string | null; quantity: number; duration: number; unit: string;
  unit_cost: number; unit_price: number; discount_percent: number; discount_amount: number; tax_rate_id: string | null; tax_rate_percent: number; gross: number; discount: number; net: number; tax: number; total: number;
  total_cost: number; margin_percent: number; is_optional: boolean; sort_order: number; notes: string | null; equipment: { id: string; sku: string; name: string } | null; supplier: { id: string; name: string } | null;
}
interface Proposal {
  id: string; proposal_number: string; status: string; title: string; currency: string; valid_until: string | null; payment_terms: string | null; terms_and_conditions: string | null; notes: string | null; internal_notes: string | null;
  sent_at: string | null; sent_to_email: string | null; accepted_at: string | null; accepted_by_name: string | null; acceptance_method: string | null; acceptance_notes: string | null; rejected_at: string | null; rejection_reason: string | null;
  current_version_id: string | null;
  project: { id: string; project_number: string; title: string; status: string; starts_at: string | null; venue_name: string | null; city: string | null; project_manager_id: string | null } | null;
  customer: { id: string; display_name: string; email: string | null; phone: string | null } | null;
  versions: Version[]; version: Version | null; sections: Section[]; items: Item[];
}
interface TaxOption { id: string; label: string; rate: number; isDefault: boolean }

const SUPPLIER_CATEGORIES = new Set(["SUPPLIER", "CATERING", "ENTERTAINMENT", "VENUE", "DECORATION", "LOGISTICS"]);

export function ProposalBuilder({ proposal: p, taxRates, people, perms }: { proposal: Proposal; taxRates: TaxOption[]; people: PersonOption[]; perms: { write: boolean; send: boolean; approve: boolean } }) {
  const { run, router } = useMutate();
  const pathname = usePathname();
  const v = p.version;
  const isCurrent = v?.id === p.current_version_id;
  const closed = p.status === "ACCEPTED" || p.status === "CANCELLED";
  const editable = Boolean(v && v.status === "DRAFT" && isCurrent && !closed && perms.write);
  const [itemDialog, setItemDialog] = useState<{ item: Item | null; sectionId: string | null } | null>(null);
  const [sectionDialog, setSectionDialog] = useState<Section | "new" | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      const res = await api.get<{ data: { url: string } }>(`/api/v1/event-proposals/${p.id}/pdf${v ? `?versionId=${v.id}` : ""}`);
      window.open(res.data.url, "_blank", "noopener");
    } catch (e) { toast.error(errorMessage(e)); } finally { setPdfBusy(false); }
  };

  const groups: { section: Section | null; items: Item[] }[] = [
    ...p.sections.map((s) => ({ section: s, items: p.items.filter((i) => i.section_id === s.id) })),
    ...(p.items.some((i) => !i.section_id || !p.sections.some((s) => s.id === i.section_id)) ? [{ section: null, items: p.items.filter((i) => !i.section_id || !p.sections.some((s) => s.id === i.section_id)) }] : []),
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Proposals", href: "/events/proposals" }, ...(p.project ? [{ label: p.project.project_number, href: `/events/projects/${p.project.id}?tab=proposals` }] : []), { label: p.proposal_number }]}
        eyebrow={`${p.proposal_number}${p.customer ? ` · ${p.customer.display_name}` : ""}`}
        title={p.title}
        meta={<>
          <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge>
          {v ? <Badge tone={statusTone(v.status)}>v{v.version_number} {humanize(v.status)}</Badge> : null}
          {p.versions.length > 1 ? (
            <select aria-label="Version" className="h-8 rounded-full border border-line bg-card px-3 text-xs" value={v?.id ?? ""} onChange={(e) => router.push(`${pathname}?v=${e.target.value}`)}>
              {p.versions.map((x) => <option key={x.id} value={x.id}>v{x.version_number} — {humanize(x.status)}{x.id === p.current_version_id ? " (current)" : ""}</option>)}
            </select>
          ) : null}
        </>}
        actions={<>
          <Button variant="secondary" leftIcon={<Download className="h-4 w-4" />} loading={pdfBusy} onClick={downloadPdf}>PDF</Button>
          {perms.write && !closed && isCurrent && v?.status !== "DRAFT" ? (
            <Button variant="secondary" leftIcon={<Copy className="h-4 w-4" />} onClick={() => run(async () => { const r = await api.post<{ data: { id: string } }>(`/api/v1/event-proposals/${p.id}/versions`, {}); router.push(pathname); return r; }, "New draft version created")}>New version</Button>
          ) : null}
          {perms.write && p.status === "SENT" ? (
            <ReasonDialog trigger={<Button variant="ghost" leftIcon={<XCircle className="h-4 w-4" />}>Reject</Button>} title="Record rejection" description="The customer declined this proposal. The project goes back to proposal preparation." submitLabel="Record rejection" success="Rejection recorded"
              onSubmit={(reason) => api.post(`/api/v1/event-proposals/${p.id}/reject`, { reason })} />
          ) : null}
          {perms.send && !closed && isCurrent && (v?.status === "DRAFT" || p.status === "SENT") ? <Button variant="primary" leftIcon={<Send className="h-4 w-4" />} disabled={!p.items.some((i) => !i.is_optional)} onClick={() => setSendOpen(true)}>{v?.status === "DRAFT" ? "Issue & send" : "Re-send"}</Button> : null}
          {perms.approve && p.status === "SENT" ? <Button variant="accent" leftIcon={<CheckCircle2 className="h-4 w-4" />} onClick={() => setApproveOpen(true)}>Record approval</Button> : null}
        </>}
      />

      {p.status === "ACCEPTED" ? <Banner tone="success">Approved by <strong>{p.accepted_by_name}</strong> ({humanize(p.acceptance_method ?? "OTHER")}){p.acceptance_notes ? ` — ${p.acceptance_notes}` : ""}. {p.project ? <Link className="font-semibold text-voltage-600 hover:underline" href={`/events/projects/${p.project.id}`}>Open project →</Link> : null}</Banner> : null}
      {p.status === "REJECTED" ? <Banner tone="danger">Rejected {dateTime(p.rejected_at)}{p.rejection_reason ? `: ${p.rejection_reason}` : ""}. Create a new version to revise it.</Banner> : null}
      {p.status === "SENT" ? <Banner tone="info">Sent {dateTime(p.sent_at)}{p.sent_to_email ? ` to ${p.sent_to_email}` : ""}. Waiting for the customer — approval is recorded explicitly, never by opening the PDF.</Banner> : null}
      {v && !editable && v.status !== "DRAFT" ? <Banner tone="neutral"><Lock className="mr-1 inline h-3.5 w-3.5" />Version {v.version_number} is {humanize(v.status).toLowerCase()} and cannot be changed{!closed && isCurrent && perms.write ? " — use “New version” to revise it" : ""}.</Banner> : null}

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {groups.length === 0 ? (
            <Panel><PanelBody className="pt-5"><p className="text-sm text-muted">No sections or items yet.{editable ? " Start with a section such as “Technique & scène” or “Prestations”." : ""}</p></PanelBody></Panel>
          ) : groups.map(({ section, items }) => (
            <Panel key={section?.id ?? "none"}>
              <PanelHeader title={section?.title ?? "Without section"} description={section?.description ?? undefined}
                actions={editable ? <>
                  <Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setItemDialog({ item: null, sectionId: section?.id ?? null })}>Item</Button>
                  {section ? <>
                    <Button size="icon" variant="ghost" aria-label="Edit section" onClick={() => setSectionDialog(section)}><Pencil className="h-3.5 w-3.5" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Delete section" onClick={() => { if (confirm(`Delete “${section.title}” and its ${items.length} item(s)?`)) void run(() => api.delete(`/api/v1/event-proposals/${p.id}/sections/${section.id}`), "Section deleted"); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </> : null}
                </> : null} />
              <PanelBody flush>
                {items.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No items in this section.</p> : (
                  <Table>
                    <THead><tr><TH>Item</TH><TH align="right">Qty × dur.</TH><TH align="right">Unit cost</TH><TH align="right">Unit price</TH><TH align="right">Disc.</TH><TH align="right">Net</TH><TH align="right">Margin</TH>{editable ? <TH /> : null}</tr></THead>
                    <TBody>
                      {items.map((it) => (
                        <TR key={it.id} className={cn(it.is_optional && "opacity-70")}>
                          <TD>
                            <span className="block font-semibold text-strong">{it.description}{it.is_optional ? <Badge tone="gold" className="ml-2">Optional</Badge> : null}</span>
                            <span className="block text-[11px] text-muted">{humanize(it.category)}{it.equipment ? ` · ${it.equipment.sku}` : ""}{it.supplier ? ` · ${it.supplier.name}` : ""}{it.staff_role ? ` · ${it.staff_role}` : ""}</span>
                          </TD>
                          <TD align="right">{Number(it.quantity)} × {Number(it.duration)} {it.unit}</TD>
                          <TD align="right">{money(it.unit_cost, p.currency)}</TD>
                          <TD align="right">{money(it.unit_price, p.currency)}</TD>
                          <TD align="right">{Number(it.discount) > 0 ? money(it.discount, p.currency) : "—"}</TD>
                          <TD align="right" className="font-semibold text-strong">{money(it.net, p.currency)}</TD>
                          <TD align="right" className={cn(Number(it.margin_percent) < 15 && "text-danger-500")}>{percent(it.margin_percent)}</TD>
                          {editable ? (
                            <TD align="right">
                              <span className="inline-flex gap-0.5">
                                <Button size="icon" variant="ghost" aria-label="Edit item" onClick={() => setItemDialog({ item: it, sectionId: it.section_id })}><Pencil className="h-3.5 w-3.5" /></Button>
                                <Button size="icon" variant="ghost" aria-label="Delete item" onClick={() => { if (confirm(`Delete “${it.description}”?`)) void run(() => api.delete(`/api/v1/event-proposals/${p.id}/items/${it.id}`), "Item deleted"); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                              </span>
                            </TD>
                          ) : null}
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                )}
              </PanelBody>
            </Panel>
          ))}
          {editable ? <Button variant="secondary" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setSectionDialog("new")}>Add section</Button> : null}
        </div>

        <div className="space-y-4">
          <TotalsPanel v={v} currency={p.currency} />
          <SettingsPanel p={p} editable={!closed && perms.write} summaryEditable={editable} />
          {p.project ? (
            <Panel>
              <PanelHeader title="Project" />
              <PanelBody className="space-y-1 text-sm">
                <Link className="font-semibold text-voltage-600 hover:underline" href={`/events/projects/${p.project.id}`}>{p.project.title}</Link>
                <p className="text-xs text-muted">{p.project.project_number} · {humanize(p.project.status)}</p>
                <p className="text-xs text-muted">{dateTime(p.project.starts_at)} · {[p.project.venue_name, p.project.city].filter(Boolean).join(", ")}</p>
              </PanelBody>
            </Panel>
          ) : null}
        </div>
      </div>

      {itemDialog ? <ItemDialog proposalId={p.id} item={itemDialog.item} sectionId={itemDialog.sectionId} sections={p.sections} taxRates={taxRates} currency={p.currency} onClose={() => setItemDialog(null)} /> : null}
      {sectionDialog ? <SectionDialog proposalId={p.id} section={sectionDialog === "new" ? null : sectionDialog} onClose={() => setSectionDialog(null)} /> : null}
      {sendOpen ? <SendDialog p={p} onClose={() => setSendOpen(false)} /> : null}
      {approveOpen ? <ApproveDialog p={p} people={people} onClose={() => setApproveOpen(false)} /> : null}
    </>
  );
}

function Banner({ tone, children }: { tone: "success" | "danger" | "info" | "neutral"; children: React.ReactNode }) {
  const cls = { success: "bg-success-050", danger: "bg-danger-050", info: "bg-voltage-050", neutral: "bg-sunken" }[tone];
  return <div className={cn("mb-4 rounded-[14px] border border-line px-4 py-3 text-sm text-strong", cls)}>{children}</div>;
}

function TotalsPanel({ v, currency }: { v: Version | null; currency: string }) {
  if (!v) return null;
  const row = (label: string, value: React.ReactNode, strong = false) => (
    <div className={cn("flex items-center justify-between py-1 text-sm", strong && "border-t border-line pt-2 font-bold text-strong")}><span className={strong ? "" : "text-muted"}>{label}</span><span className="num">{value}</span></div>
  );
  return (
    <Panel>
      <PanelHeader title="Totals" eyebrow={`Version ${v.version_number}`} description="Computed by the database from the lines (optional items excluded)." />
      <PanelBody>
        {row("Subtotal", money(v.subtotal, currency))}
        {row("Discount", Number(v.discount_total) ? `−${money(v.discount_total, currency)}` : "—")}
        {row("Net (excl. VAT)", money(v.net_total, currency))}
        {row("VAT", money(v.tax_total, currency))}
        {row("Total incl. VAT", money(v.total, currency), true)}
        <div className="mt-4 rounded-[14px] bg-sunken p-3">
          <p className="eyebrow mb-1">Internal — never printed</p>
          {row("Total cost", money(v.total_cost, currency))}
          {row("Expected profit", money(v.expected_profit, currency))}
          {row("Margin", <span className={cn(Number(v.expected_margin_percent) < 20 ? "text-danger-500" : "text-strong")}>{percent(v.expected_margin_percent)}</span>)}
        </div>
        {v.issued_at ? <p className="mt-3 text-xs text-muted">Issued {dateTime(v.issued_at)}</p> : null}
      </PanelBody>
    </Panel>
  );
}

function SettingsPanel({ p, editable, summaryEditable }: { p: Proposal; editable: boolean; summaryEditable: boolean }) {
  const { busy, run } = useMutate();
  return (
    <Panel>
      <PanelHeader title="Terms" />
      <PanelBody>
        <form className="space-y-3" key={`${p.id}-${p.version?.id}`} onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          void run(() => api.patch(`/api/v1/event-proposals/${p.id}`, {
            title: opt(fd.get("title")), validUntil: opt(fd.get("validUntil")) ?? null, paymentTerms: opt(fd.get("paymentTerms")) ?? null, termsAndConditions: opt(fd.get("terms")) ?? null,
            notes: opt(fd.get("notes")) ?? null, internalNotes: opt(fd.get("internalNotes")) ?? null, ...(summaryEditable ? { summary: opt(fd.get("summary")) ?? null } : {}),
          }), "Proposal saved");
        }}>
          <fieldset disabled={!editable} className="space-y-3">
            <Field label="Title" htmlFor="pp-title"><Input id="pp-title" name="title" defaultValue={p.title} /></Field>
            <Field label="Valid until" htmlFor="pp-valid" hint={p.valid_until ? `Currently ${date(p.valid_until)}` : undefined}><Input id="pp-valid" name="validUntil" type="date" defaultValue={p.valid_until ?? ""} /></Field>
            <Field label="Summary (this version)" htmlFor="pp-summary"><Textarea id="pp-summary" name="summary" rows={3} defaultValue={p.version?.summary ?? ""} disabled={!summaryEditable} /></Field>
            <Field label="Payment terms" htmlFor="pp-pay"><Textarea id="pp-pay" name="paymentTerms" rows={2} defaultValue={p.payment_terms ?? ""} placeholder="30 % à la commande, solde à J+30 après l'événement" /></Field>
            <Field label="Terms & conditions" htmlFor="pp-terms"><Textarea id="pp-terms" name="terms" rows={4} defaultValue={p.terms_and_conditions ?? ""} /></Field>
            <Field label="Notes" htmlFor="pp-notes"><Textarea id="pp-notes" name="notes" rows={2} defaultValue={p.notes ?? ""} /></Field>
            <Field label="Internal notes" htmlFor="pp-int"><Textarea id="pp-int" name="internalNotes" rows={2} defaultValue={p.internal_notes ?? ""} /></Field>
          </fieldset>
          {editable ? <div className="flex justify-end"><Button type="submit" size="sm" variant="primary" loading={busy}>Save terms</Button></div> : null}
        </form>
      </PanelBody>
    </Panel>
  );
}

function SectionDialog({ proposalId, section, onClose }: { proposalId: string; section: Section | null; onClose: () => void }) {
  const { busy, run } = useMutate();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={section ? "Edit section" : "New section"}>
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const body = { title: opt(fd.get("title")), description: opt(fd.get("description")) ?? (section ? null : undefined), sortOrder: opt(fd.get("sortOrder")) };
          const r = await run(() => (section ? api.patch(`/api/v1/event-proposals/${proposalId}/sections/${section.id}`, body) : api.post(`/api/v1/event-proposals/${proposalId}/sections`, body)), section ? "Section updated" : "Section added");
          if (r) onClose();
        }}>
          <Field label="Title" required htmlFor="sec-title"><Input id="sec-title" name="title" required defaultValue={section?.title ?? ""} placeholder="Technique & scène" /></Field>
          <Field label="Description" htmlFor="sec-desc"><Textarea id="sec-desc" name="description" rows={2} defaultValue={section?.description ?? ""} /></Field>
          <Field label="Order" htmlFor="sec-order"><Input id="sec-order" name="sortOrder" type="number" min={0} defaultValue={section?.sort_order ?? ""} placeholder="Last" /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ItemDialog({ proposalId, item, sectionId, sections, taxRates, currency, onClose }: { proposalId: string; item: Item | null; sectionId: string | null; sections: Section[]; taxRates: TaxOption[]; currency: string; onClose: () => void }) {
  const { busy, run } = useMutate();
  const [category, setCategory] = useState(item?.category ?? "EQUIPMENT");
  const [equipment, setEquipment] = useState<{ id: string; name: string } | null>(item?.equipment ? { id: item.equipment.id, name: item.equipment.name } : null);
  const [f, setF] = useState({
    description: item?.description ?? "", quantity: String(item?.quantity ?? 1), duration: String(item?.duration ?? 1), unit: item?.unit ?? "day",
    unitCost: String(item?.unit_cost ?? 0), unitPrice: String(item?.unit_price ?? 0), discountPercent: String(item?.discount_percent ?? 0), discountAmount: String(item?.discount_amount ?? 0),
    taxRateId: item ? item.tax_rate_id ?? "" : taxRates.find((t) => t.isDefault)?.id ?? "",
  });
  const suppliers = useSuppliers(SUPPLIER_CATEGORIES.has(category));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const rate = taxRates.find((t) => t.id === f.taxRateId)?.rate ?? 0;
  let preview: ReturnType<typeof computeLine> | null = null;
  try { preview = computeLine({ quantity: Number(f.quantity || 0) * Number(f.duration || 0), unitPrice: f.unitPrice || 0, discountPercent: f.discountPercent || 0, discountAmount: f.discountAmount || 0, taxRatePercent: rate }, currency); } catch { preview = null; }
  const cost = Number(f.quantity || 0) * Number(f.duration || 0) * Number(f.unitCost || 0);
  const onPick = (e: EquipmentOption | null) => {
    setEquipment(e ? { id: e.id, name: e.name } : null);
    if (e) setF((x) => ({ ...x, description: x.description || e.name, unitPrice: Number(x.unitPrice) ? x.unitPrice : String(e.dailyPrice ?? 0), unitCost: Number(x.unitCost) ? x.unitCost : String(e.internalDailyCost ?? 0) }));
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={item ? "Edit item" : "New item"} description="Totals and margins are recomputed by the database when you save." size="xl">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const body = {
            sectionId: opt(fd.get("sectionId")) ?? null, category, description: f.description.trim(), equipmentId: category === "EQUIPMENT" ? equipment?.id ?? null : null,
            supplierId: SUPPLIER_CATEGORIES.has(category) ? opt(fd.get("supplierId")) ?? null : null, staffRole: category === "STAFF" ? opt(fd.get("staffRole")) ?? null : null,
            quantity: f.quantity, duration: f.duration, unit: f.unit.trim() || "unit", unitCost: f.unitCost || "0", unitPrice: f.unitPrice || "0", discountPercent: f.discountPercent || 0, discountAmount: f.discountAmount || "0",
            taxRateId: f.taxRateId || null, isOptional: fd.get("isOptional") === "on", notes: opt(fd.get("notes")) ?? null,
          };
          const r = await run(() => (item ? api.patch(`/api/v1/event-proposals/${proposalId}/items/${item.id}`, body) : api.post(`/api/v1/event-proposals/${proposalId}/items`, body)), item ? "Item updated" : "Item added");
          if (r) onClose();
        }}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Category" htmlFor="it-cat"><Select id="it-cat" value={category} onChange={(e) => setCategory(e.target.value)}>{PROPOSAL_ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></Field>
            <Field label="Section" htmlFor="it-sec"><Select id="it-sec" name="sectionId" defaultValue={sectionId ?? ""}><option value="">— None —</option>{sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</Select></Field>
            <Field label="Tax rate" htmlFor="it-tax"><Select id="it-tax" value={f.taxRateId} onChange={set("taxRateId")}><option value="">No VAT</option>{taxRates.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
            {category === "EQUIPMENT" ? <Field label="Equipment" className="sm:col-span-3" hint="Pre-fills description, daily price and internal daily cost."><EquipmentPicker value={equipment?.id ?? null} label={equipment?.name} onPick={onPick} /></Field> : null}
            {SUPPLIER_CATEGORIES.has(category) ? <Field label="Supplier" htmlFor="it-sup" className="sm:col-span-3"><Select id="it-sup" name="supplierId" defaultValue={item?.supplier_id ?? ""} key={suppliers.length}><option value="">— To be chosen —</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field> : null}
            {category === "STAFF" ? <Field label="Staff role" htmlFor="it-role" className="sm:col-span-3"><Input id="it-role" name="staffRole" defaultValue={item?.staff_role ?? ""} placeholder="Régisseur lumière" /></Field> : null}
            <Field label="Description" required htmlFor="it-desc" className="sm:col-span-3"><Input id="it-desc" required value={f.description} onChange={set("description")} /></Field>
            <Field label="Quantity" required htmlFor="it-qty"><Input id="it-qty" type="number" min={0.01} step="0.01" required value={f.quantity} onChange={set("quantity")} /></Field>
            <Field label="Duration" required htmlFor="it-dur" hint="Days, shows, sessions…"><Input id="it-dur" type="number" min={0.01} step="0.01" required value={f.duration} onChange={set("duration")} /></Field>
            <Field label="Unit" htmlFor="it-unit"><Input id="it-unit" value={f.unit} onChange={set("unit")} placeholder="day, person, flat…" /></Field>
            <Field label={`Unit cost (${currency})`} htmlFor="it-cost" hint="Internal — 0 on equipment uses the internal cost policy at approval."><Input id="it-cost" type="number" min={0} step="0.001" value={f.unitCost} onChange={set("unitCost")} /></Field>
            <Field label={`Unit price (${currency})`} htmlFor="it-price"><Input id="it-price" type="number" min={0} step="0.001" value={f.unitPrice} onChange={set("unitPrice")} /></Field>
            <Field label="Discount %" htmlFor="it-dp"><Input id="it-dp" type="number" min={0} max={100} step="0.01" value={f.discountPercent} onChange={set("discountPercent")} /></Field>
            <Field label={`Discount amount (${currency})`} htmlFor="it-da"><Input id="it-da" type="number" min={0} step="0.001" value={f.discountAmount} onChange={set("discountAmount")} /></Field>
            <Field label="Notes" htmlFor="it-notes" className="sm:col-span-2"><Input id="it-notes" name="notes" defaultValue={item?.notes ?? ""} /></Field>
          </div>
          <Checkbox name="isOptional" defaultChecked={item?.is_optional ?? false} label="Optional item (shown as an option, excluded from totals)" />
          {preview ? (
            <div className="grid grid-cols-2 gap-2 rounded-[14px] bg-sunken p-3 text-xs sm:grid-cols-5">
              <span>Gross <b className="num block text-sm text-strong">{money(preview.gross, currency)}</b></span>
              <span>Discount <b className="num block text-sm text-strong">{money(preview.discount, currency)}</b></span>
              <span>Net <b className="num block text-sm text-strong">{money(preview.net, currency)}</b></span>
              <span>Total TTC <b className="num block text-sm text-strong">{money(preview.total, currency)}</b></span>
              <span>Cost / margin <b className="num block text-sm text-strong">{money(cost, currency)} · {Number(preview.net) ? percent(((Number(preview.net) - cost) / Number(preview.net)) * 100) : "—"}</b></span>
            </div>
          ) : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>{item ? "Save item" : "Add item"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SendDialog({ p, onClose }: { p: Proposal; onClose: () => void }) {
  const { router } = useMutate();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={p.version?.status === "DRAFT" ? "Issue & send proposal" : "Re-send proposal"} description={p.version?.status === "DRAFT" ? `Version ${p.version.version_number} will be frozen (issued). The PDF is generated and e-mailed with a 7-day link.` : "The issued version's PDF is e-mailed again."}>
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          setBusy(true);
          try {
            const res = await api.post<{ data: { emailQueued: boolean; warnings: string[] } }>(`/api/v1/event-proposals/${p.id}/send`, { toEmail: opt(fd.get("toEmail")), contactName: opt(fd.get("contactName")) });
            toast.success(res.data.emailQueued ? "Proposal issued and e-mailed" : "Proposal issued");
            for (const w of res.data.warnings) toast.warning(w);
            onClose(); router.refresh();
          } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
        }}>
          <Field label="Recipient e-mail" htmlFor="sd-to" hint="Defaults to the customer's e-mail."><Input id="sd-to" name="toEmail" type="email" defaultValue={p.sent_to_email ?? p.customer?.email ?? ""} /></Field>
          <Field label="Greeting name" htmlFor="sd-name"><Input id="sd-name" name="contactName" defaultValue={p.customer?.display_name ?? ""} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={busy} leftIcon={<Send className="h-4 w-4" />}>Send</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ApproveDialog({ p, people, onClose }: { p: Proposal; people: PersonOption[]; onClose: () => void }) {
  const { busy, run } = useMutate();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Record customer approval" size="lg"
        description="Only record approval when you hold the customer's explicit acceptance (signed copy, written confirmation, purchase order…). Opening or downloading the PDF is never an approval.">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const r = await run(() => api.post(`/api/v1/event-proposals/${p.id}/approve`, { acceptedByName: opt(fd.get("acceptedByName")), method: fd.get("method"), notes: opt(fd.get("notes")), projectManagerId: opt(fd.get("projectManagerId")) }),
            "Approval recorded — budget, planning and requirements created");
          if (r) onClose();
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Accepted by" required htmlFor="ap-name"><Input id="ap-name" name="acceptedByName" required placeholder="Name of the signatory" /></Field>
            <Field label="Method" htmlFor="ap-method"><Select id="ap-method" name="method" defaultValue="SIGNED_DOCUMENT">{events.ACCEPTANCE_METHODS.map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select></Field>
            <Field label="Project manager" htmlFor="ap-pm"><PersonSelect id="ap-pm" name="projectManagerId" people={people} defaultValue={p.project?.project_manager_id} emptyLabel="— Keep current —" /></Field>
            <Field label="Notes / reference" htmlFor="ap-notes"><Input id="ap-notes" name="notes" placeholder="PO n°, e-mail date…" /></Field>
          </div>
          <div className="rounded-[14px] bg-sunken p-3 text-xs text-muted">Approving version {p.version?.version_number} for <b className="num text-strong">{money(p.version?.net_total ?? 0, p.currency)}</b> excl. VAT. This sets the contract value, creates the approved budget, 9 milestones, the production tasks, checklists, the event-day timeline and the equipment, crew and supplier requirements.</div>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" variant="accent" loading={busy} leftIcon={<CheckCircle2 className="h-4 w-4" />}>Record approval</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
