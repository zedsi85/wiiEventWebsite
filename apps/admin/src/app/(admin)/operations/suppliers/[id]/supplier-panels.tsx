"use client";

import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, Field, Input, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table, Textarea } from "@wiievent/ui";
import { PROPOSAL_ITEM_CATEGORIES, humanize } from "@wiievent/shared/enums";
import { api } from "@/lib/api-client";
import { date, money } from "@/lib/format";
import { FormDialog, SectionEmpty, checked, opt, optNull, useOpsAction } from "@/components/operations/ui";

interface Contact { id: string; first_name: string; last_name: string; job_title: string | null; email: string | null; phone: string | null; is_primary: boolean; notes: string | null }
interface Service { id: string; category: string; name: string; description: string | null; is_active: boolean }
interface RateCard { id: string; service_id: string | null; name: string; unit: string; unit_cost: number; currency: string; min_quantity: number | null; valid_from: string; valid_to: string | null; is_active: boolean; notes: string | null }

/* ───────── Contacts ───────── */

function ContactFields({ c }: { c?: Contact }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="First name" required htmlFor="sc-fn"><Input id="sc-fn" name="firstName" required defaultValue={c?.first_name ?? ""} /></Field>
      <Field label="Last name" htmlFor="sc-ln"><Input id="sc-ln" name="lastName" defaultValue={c?.last_name ?? ""} /></Field>
      <Field label="Job title" htmlFor="sc-jt" className="sm:col-span-2"><Input id="sc-jt" name="jobTitle" defaultValue={c?.job_title ?? ""} /></Field>
      <Field label="Email" htmlFor="sc-em"><Input id="sc-em" name="email" type="email" defaultValue={c?.email ?? ""} /></Field>
      <Field label="Phone" htmlFor="sc-ph"><Input id="sc-ph" name="phone" defaultValue={c?.phone ?? ""} /></Field>
      <Field label="Notes" htmlFor="sc-notes" className="sm:col-span-2"><Input id="sc-notes" name="notes" defaultValue={c?.notes ?? ""} /></Field>
      <Checkbox name="isPrimary" defaultChecked={c?.is_primary} label="Primary contact" />
    </div>
  );
}
const contactBody = (fd: FormData) => ({ firstName: opt(fd, "firstName"), lastName: opt(fd, "lastName") ?? "", jobTitle: optNull(fd, "jobTitle"), email: optNull(fd, "email"), phone: optNull(fd, "phone"), notes: optNull(fd, "notes"), isPrimary: checked(fd, "isPrimary") });

export function ContactsPanel({ supplierId, contacts, canWrite }: { supplierId: string; contacts: Contact[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  const url = `/api/v1/suppliers/${supplierId}/contacts`;
  const sorted = [...contacts].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.first_name.localeCompare(b.first_name));
  return (
    <Panel>
      <PanelHeader title="Contacts" actions={canWrite ? (
        <FormDialog trigger={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add contact</Button>} title="New contact" submitLabel="Add" success="Contact added" onSubmit={(fd) => api.post(url, contactBody(fd))}>
          <ContactFields />
        </FormDialog>
      ) : null} />
      <PanelBody flush>
        {sorted.length === 0 ? <SectionEmpty>No contacts yet.</SectionEmpty> : (
          <ul className="divide-y divide-line">
            {sorted.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-strong">{c.first_name} {c.last_name}{c.is_primary ? <Badge tone="gold">Primary</Badge> : null}</p>
                  <p className="text-xs text-muted">{[c.job_title, c.email, c.phone].filter(Boolean).join(" · ") || "—"}</p>
                </div>
                {canWrite ? (
                  <div className="flex shrink-0 gap-1">
                    {!c.is_primary ? <Button size="sm" variant="ghost" loading={busy === `p-${c.id}`} onClick={() => run(`p-${c.id}`, () => api.patch(`${url}/${c.id}`, { isPrimary: true }), "Primary contact set")} leftIcon={<Star className="h-3.5 w-3.5" />}>Primary</Button> : null}
                    <FormDialog trigger={<Button size="sm" variant="ghost" aria-label="Edit contact"><Pencil className="h-3.5 w-3.5" /></Button>} title="Edit contact" success="Contact updated" onSubmit={(fd) => api.patch(`${url}/${c.id}`, contactBody(fd))}>
                      <ContactFields c={c} />
                    </FormDialog>
                    <Button size="sm" variant="ghost" aria-label="Delete contact" loading={busy === c.id} onClick={() => confirm(`Remove ${c.first_name} ${c.last_name}?`) && run(c.id, () => api.delete(`${url}/${c.id}`), "Contact removed")}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────── Services ───────── */

function ServiceFields({ s }: { s?: Service }) {
  return (
    <>
      <Field label="Name" required htmlFor="sv-name"><Input id="sv-name" name="name" required defaultValue={s?.name ?? ""} /></Field>
      <Field label="Category" htmlFor="sv-cat"><Select id="sv-cat" name="category" defaultValue={s?.category ?? "SUPPLIER"}>{PROPOSAL_ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></Field>
      <Field label="Description" htmlFor="sv-desc"><Textarea id="sv-desc" name="description" rows={2} defaultValue={s?.description ?? ""} /></Field>
      <Checkbox name="isActive" defaultChecked={s?.is_active ?? true} label="Active" />
    </>
  );
}
const serviceBody = (fd: FormData) => ({ name: opt(fd, "name"), category: opt(fd, "category"), description: optNull(fd, "description"), isActive: checked(fd, "isActive") });

export function ServicesPanel({ supplierId, services, canWrite }: { supplierId: string; services: Service[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  const url = `/api/v1/suppliers/${supplierId}/services`;
  return (
    <Panel>
      <PanelHeader title="Services" actions={canWrite ? (
        <FormDialog trigger={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add service</Button>} title="New service" size="sm" submitLabel="Add" success="Service added" onSubmit={(fd) => api.post(url, serviceBody(fd))}>
          <ServiceFields />
        </FormDialog>
      ) : null} />
      <PanelBody flush>
        {services.length === 0 ? <SectionEmpty>No services listed.</SectionEmpty> : (
          <ul className="divide-y divide-line">
            {services.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-strong">{s.name}<Badge tone="neutral">{humanize(s.category)}</Badge>{s.is_active ? null : <Badge tone="danger">Inactive</Badge>}</p>
                  {s.description ? <p className="text-xs text-muted">{s.description}</p> : null}
                </div>
                {canWrite ? (
                  <div className="flex shrink-0 gap-1">
                    <FormDialog trigger={<Button size="sm" variant="ghost" aria-label="Edit service"><Pencil className="h-3.5 w-3.5" /></Button>} title="Edit service" size="sm" success="Service updated" onSubmit={(fd) => api.patch(`${url}/${s.id}`, serviceBody(fd))}>
                      <ServiceFields s={s} />
                    </FormDialog>
                    <Button size="sm" variant="ghost" aria-label="Delete service" loading={busy === s.id} onClick={() => confirm("Delete this service and its rate cards?") && run(s.id, () => api.delete(`${url}/${s.id}`), "Service deleted")}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────── Rate cards ───────── */

function RateCardFields({ r, services }: { r?: RateCard; services: Service[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Name" required htmlFor="rc-name" className="sm:col-span-2"><Input id="rc-name" name="name" required defaultValue={r?.name ?? ""} /></Field>
      <Field label="Service" htmlFor="rc-svc"><Select id="rc-svc" name="serviceId" defaultValue={r?.service_id ?? ""}><option value="">—</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
      <Field label="Unit" required htmlFor="rc-unit"><Input id="rc-unit" name="unit" required defaultValue={r?.unit ?? "unit"} placeholder="person, shift, trip, piece…" /></Field>
      <Field label="Unit cost (TND, HT)" required htmlFor="rc-cost"><Input id="rc-cost" name="unitCost" required inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" defaultValue={r ? String(r.unit_cost) : ""} /></Field>
      <Field label="Minimum quantity" htmlFor="rc-min"><Input id="rc-min" name="minQuantity" type="number" min={0} step="0.01" defaultValue={r?.min_quantity != null ? String(r.min_quantity) : ""} /></Field>
      <Field label="Valid from" htmlFor="rc-from"><Input id="rc-from" name="validFrom" type="date" defaultValue={r?.valid_from ?? ""} /></Field>
      <Field label="Valid to" htmlFor="rc-to"><Input id="rc-to" name="validTo" type="date" defaultValue={r?.valid_to ?? ""} /></Field>
      <Field label="Notes" htmlFor="rc-notes" className="sm:col-span-2"><Input id="rc-notes" name="notes" defaultValue={r?.notes ?? ""} /></Field>
      <Checkbox name="isActive" defaultChecked={r?.is_active ?? true} label="Active" />
    </div>
  );
}
const rateBody = (fd: FormData) => {
  const min = opt(fd, "minQuantity");
  return { name: opt(fd, "name"), serviceId: optNull(fd, "serviceId"), unit: opt(fd, "unit"), unitCost: opt(fd, "unitCost"), minQuantity: min ? Number(min) : null, validFrom: opt(fd, "validFrom"), validTo: optNull(fd, "validTo"), notes: optNull(fd, "notes"), isActive: checked(fd, "isActive") };
};

export function RateCardsPanel({ supplierId, cards, services, canWrite }: { supplierId: string; cards: RateCard[]; services: Service[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  const url = `/api/v1/suppliers/${supplierId}/rate-cards`;
  const serviceName = (id: string | null) => services.find((s) => s.id === id)?.name ?? null;
  return (
    <Panel>
      <PanelHeader title="Rate cards" description="Negotiated prices used to prefill purchase-order lines." actions={canWrite ? (
        <FormDialog trigger={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add rate card</Button>} title="New rate card" submitLabel="Add" success="Rate card added" onSubmit={(fd) => api.post(url, rateBody(fd))}>
          <RateCardFields services={services} />
        </FormDialog>
      ) : null} />
      <PanelBody flush>
        {cards.length === 0 ? <SectionEmpty>No rate cards yet.</SectionEmpty> : (
          <Table>
            <THead><tr><TH>Item</TH><TH align="right">Unit cost</TH><TH>Unit</TH><TH>Validity</TH><TH />{canWrite ? <TH /> : null}</tr></THead>
            <TBody>
              {cards.map((r) => (
                <TR key={r.id}>
                  <TD><span className="block font-semibold text-strong">{r.name}</span>{serviceName(r.service_id) ? <span className="block text-xs text-muted">{serviceName(r.service_id)}</span> : null}</TD>
                  <TD align="right" className="num">{money(r.unit_cost, r.currency)}</TD>
                  <TD className="text-xs">{r.unit}{r.min_quantity ? ` (min ${r.min_quantity})` : ""}</TD>
                  <TD className="num text-xs text-muted">{date(r.valid_from)} → {r.valid_to ? date(r.valid_to) : "open"}</TD>
                  <TD>{r.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}</TD>
                  {canWrite ? (
                    <TD align="right">
                      <span className="inline-flex gap-1">
                        <FormDialog trigger={<Button size="sm" variant="ghost" aria-label="Edit rate card"><Pencil className="h-3.5 w-3.5" /></Button>} title="Edit rate card" success="Rate card updated" onSubmit={(fd) => api.patch(`${url}/${r.id}`, rateBody(fd))}>
                          <RateCardFields r={r} services={services} />
                        </FormDialog>
                        <Button size="sm" variant="ghost" aria-label="Delete rate card" loading={busy === r.id} onClick={() => confirm("Delete this rate card?") && run(r.id, () => api.delete(`${url}/${r.id}`), "Rate card deleted")}><Trash2 className="h-3.5 w-3.5" /></Button>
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
  );
}
