"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Badge, Button, Dialog, DialogContent, DialogTrigger, Field, Input, Menu, MenuContent, MenuItem, MenuTrigger, Select, Textarea, cn } from "@wiievent/ui";
import { LEAD_SOURCES, LEAD_STATUSES, LEAD_TRANSITIONS, humanize, type LeadStatus } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { date, money } from "@/lib/format";

interface Lead {
  id: string; lead_number: string; division: "RENTAL" | "EVENT_PRODUCTION"; status: LeadStatus; source: string; title: string; contact_name: string | null; company_name: string | null;
  event_date: string | null; estimated_value: string | null; currency: string; probability: number | null; next_action_at: string | null; created_at: string;
  converted_rental_request_id: string | null; converted_event_project_id: string | null;
  customer: { id: string; display_name: string } | null; owner: { id: string; full_name: string } | null;
}

const COLUMNS: LeadStatus[] = ["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "WON", "LOST"];

export function PipelineBoard({ leads, division, canWrite }: { leads: Lead[]; division: string; canWrite: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const move = async (lead: Lead, status: LeadStatus) => {
    const reason = status === "LOST" ? prompt("Reason for losing this lead?") ?? undefined : undefined;
    try { await api.post(`/api/v1/leads/${lead.id}/transition`, { status, reason }); router.refresh(); } catch (e) { toast.error(errorMessage(e)); }
  };
  const totals = (s: LeadStatus) => leads.filter((l) => l.status === s).reduce((sum, l) => sum + Number(l.estimated_value ?? 0), 0);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Select value={division} onChange={(e) => router.push(`${pathname}${e.target.value ? `?division=${e.target.value}` : ""}`)} className="h-10 w-52 text-[13px]" aria-label="Division">
          <option value="">Both divisions</option><option value="RENTAL">Rental</option><option value="EVENT_PRODUCTION">Event production</option>
        </Select>
        {canWrite ? <CreateLeadButton /> : null}
      </div>
      <div className="grid gap-3 overflow-x-auto pb-2" style={{ gridTemplateColumns: `repeat(${COLUMNS.length}, minmax(230px, 1fr))` }}>
        {COLUMNS.map((col) => {
          const items = leads.filter((l) => l.status === col);
          return (
            <section key={col} className={cn("flex min-h-[40vh] flex-col rounded-[18px] border border-line bg-neutral-050/60 p-2", (col === "WON" || col === "LOST") && "bg-sunken/60")}>
              <header className="flex items-center justify-between px-2 py-1.5">
                <span className="eyebrow">{humanize(col)}</span>
                <span className="font-mono text-[10.5px] text-muted">{items.length}{totals(col) > 0 ? ` · ${money(totals(col)).replace(" TND", "k")}` : ""}</span>
              </header>
              <div className="space-y-2">
                {items.map((l) => (
                  <article key={l.id} className="rounded-[14px] border border-line bg-card p-3 shadow-[var(--shadow-xs)]">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/customers/pipeline/${l.id}`} className="min-w-0 text-sm font-semibold text-strong hover:underline leading-snug">{l.title}</Link>
                      <Badge tone={l.division === "RENTAL" ? "voltage" : "pulse"}>{l.division === "RENTAL" ? "Rental" : "Event"}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted truncate">{l.customer?.display_name ?? l.company_name ?? l.contact_name ?? "—"}</p>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="num text-strong">{l.estimated_value ? money(l.estimated_value, l.currency) : "—"}</span>
                      <span className="text-muted">{l.event_date ? date(l.event_date) : humanize(l.source)}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[11px] text-muted">{l.owner?.full_name ?? "Unassigned"}</span>
                      {canWrite && LEAD_TRANSITIONS[l.status].length ? (
                        <Menu>
                          <MenuTrigger asChild><button type="button" className="rounded-full bg-sunken px-2.5 py-1 text-[11px] font-semibold text-strong hover:bg-neutral-200">Move ▾</button></MenuTrigger>
                          <MenuContent>{LEAD_TRANSITIONS[l.status].map((s) => <MenuItem key={s} onSelect={() => move(l, s)} destructive={s === "LOST"}>{humanize(s)}</MenuItem>)}</MenuContent>
                        </Menu>
                      ) : null}
                    </div>
                    {l.converted_event_project_id ? <Link href={`/events/projects/${l.converted_event_project_id}`} className="mt-2 block text-[11px] font-semibold text-voltage-600 hover:underline">Open project →</Link> : null}
                    {l.converted_rental_request_id ? <Link href={`/rental/requests/${l.converted_rental_request_id}`} className="mt-2 block text-[11px] font-semibold text-voltage-600 hover:underline">Open request →</Link> : null}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

const opt = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function CreateLeadButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.post("/api/v1/leads", { division: fd.get("division"), title: opt(fd.get("title")), source: fd.get("source"), contactName: opt(fd.get("contactName")), contactEmail: opt(fd.get("contactEmail")), contactPhone: opt(fd.get("contactPhone")), companyName: opt(fd.get("companyName")), eventDate: opt(fd.get("eventDate")), estimatedValue: opt(fd.get("estimatedValue")), description: opt(fd.get("description")) });
      toast.success("Lead created"); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New lead</Button></DialogTrigger>
      <DialogContent title="New lead" size="lg">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Division" required htmlFor="l-div"><Select id="l-div" name="division" defaultValue="EVENT_PRODUCTION"><option value="RENTAL">Rental</option><option value="EVENT_PRODUCTION">Event production</option></Select></Field>
            <Field label="Source" htmlFor="l-src"><Select id="l-src" name="source" defaultValue="PHONE">{LEAD_SOURCES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
            <Field label="Title" required htmlFor="l-title" className="sm:col-span-2"><Input id="l-title" name="title" required placeholder="Product launch — 300 guests" /></Field>
            <Field label="Contact name" htmlFor="l-cn"><Input id="l-cn" name="contactName" /></Field>
            <Field label="Company" htmlFor="l-co"><Input id="l-co" name="companyName" /></Field>
            <Field label="Email" htmlFor="l-em"><Input id="l-em" name="contactEmail" type="email" /></Field>
            <Field label="Phone" htmlFor="l-ph"><Input id="l-ph" name="contactPhone" /></Field>
            <Field label="Event date" htmlFor="l-date"><Input id="l-date" name="eventDate" type="date" /></Field>
            <Field label="Estimated value (TND)" htmlFor="l-val"><Input id="l-val" name="estimatedValue" type="number" min={0} step="0.001" /></Field>
            <Field label="Description" htmlFor="l-desc" className="sm:col-span-2"><Textarea id="l-desc" name="description" rows={3} /></Field>
          </div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Create lead</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { LEAD_STATUSES };
