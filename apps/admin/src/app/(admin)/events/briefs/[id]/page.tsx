import Link from "next/link";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { getBrief, listPeople } from "@/server/modules/events/service";
import { date, dateTime, money } from "@/lib/format";
import { BriefActions, BriefNotes } from "./brief-actions";

export const dynamic = "force-dynamic";

const REQUIREMENTS: [string, string][] = [
  ["technical_requirements", "Technical"], ["sound_requirements", "Sound"], ["lighting_requirements", "Lighting"], ["led_requirements", "LED / video"],
  ["stage_requirements", "Stage & structures"], ["furniture_requirements", "Furniture"], ["catering_requirements", "Catering"], ["entertainment_requirements", "Entertainment"],
];

export default async function BriefPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("events.briefs.read");
  const [b, people] = await Promise.all([getBrief(db, id), listPeople(db)]);
  const canWrite = hasPermission(actor, "events.briefs.write");
  const canConvert = hasPermission(actor, "events.projects.write");
  const customer = b.customer as { id: string; display_name: string; customer_number: string; email: string | null; phone: string | null } | null;
  const assigned = people.find((p) => p.id === b.assigned_to);
  const refs = (Array.isArray(b.reference_files) ? b.reference_files : []) as { name?: string; url?: string }[];
  const open = b.status === "NEW" || b.status === "REVIEWING";
  const rb = b as unknown as Record<string, string | null>;
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Event briefs", href: "/events/briefs" }, { label: b.brief_number }]}
        eyebrow={`${b.brief_number} · ${humanize(b.source)}`}
        title={b.title}
        meta={<><Badge tone={statusTone(b.status)}>{humanize(b.status)}</Badge><Badge tone="neutral">{humanize(b.event_type)}</Badge>{assigned ? <Badge tone="voltage">{assigned.full_name}</Badge> : null}</>}
        actions={open && (canWrite || canConvert) ? (
          <BriefActions briefId={b.id} people={people} assignedTo={b.assigned_to} canWrite={canWrite} canConvert={canConvert}
            customer={customer ? { id: customer.id, label: customer.display_name } : null} defaultSalesOwner={b.assigned_to ?? actor.userId} />
        ) : null}
      />
      {b.status === "CONVERTED" && b.converted_project_id ? (
        <div className="mb-4 rounded-[14px] border border-line bg-success-050 px-4 py-3 text-sm">Converted into a project. <Link className="font-semibold text-voltage-600 hover:underline" href={`/events/projects/${b.converted_project_id}`}>Open project →</Link></div>
      ) : null}
      {b.status === "DECLINED" ? <div className="mb-4 rounded-[14px] border border-line bg-danger-050 px-4 py-3 text-sm">Declined{b.declined_reason ? `: ${b.declined_reason}` : ""}</div> : null}
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Event" />
            <PanelBody>
              <DescriptionList columns={3} items={[
                { label: "Type", value: humanize(b.event_type) },
                { label: "Date", value: b.event_date ? `${date(b.event_date)}${b.event_end_date && b.event_end_date !== b.event_date ? ` → ${date(b.event_end_date)}` : ""}` : null },
                { label: "Start time", value: b.start_time ? b.start_time.slice(0, 5) : null },
                { label: "Duration", value: b.duration_hours != null ? `${Number(b.duration_hours)} h` : null },
                { label: "Venue", value: b.location_name },
                { label: "City", value: b.city },
                { label: "Venue needed", value: b.venue_needed ? "Yes — find a venue" : "No" },
                { label: "Attendees", value: b.expected_attendees != null ? <span className="num">{b.expected_attendees}</span> : null },
                { label: "Budget", value: b.estimated_budget != null ? money(b.estimated_budget, b.currency) : null },
              ]} />
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title="Objectives & creative direction" />
            <PanelBody className="grid gap-4 sm:grid-cols-2">
              <div><p className="eyebrow">Objectives</p><p className="mt-1 whitespace-pre-wrap text-sm text-strong">{b.objectives ?? <span className="text-neutral-400">—</span>}</p></div>
              <div><p className="eyebrow">Creative direction</p><p className="mt-1 whitespace-pre-wrap text-sm text-strong">{b.creative_direction ?? <span className="text-neutral-400">—</span>}</p></div>
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title="Requirements" />
            <PanelBody className="grid gap-4 sm:grid-cols-2">
              {REQUIREMENTS.map(([k, lbl]) => (
                <div key={k}><p className="eyebrow">{lbl}</p><p className="mt-1 whitespace-pre-wrap text-sm text-strong">{rb[k] ?? <span className="text-neutral-400">—</span>}</p></div>
              ))}
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title="Reference files" />
            <PanelBody>
              {refs.length ? (
                <ul className="space-y-1.5 text-sm">{refs.map((r, i) => <li key={i}>{r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="text-voltage-600 hover:underline">{r.name || r.url}</a> : r.name}</li>)}</ul>
              ) : <p className="text-sm text-muted">No reference files.</p>}
            </PanelBody>
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Client" />
            <PanelBody>
              <DescriptionList columns={1} items={[
                { label: "Customer", value: customer ? <Link className="text-voltage-600 hover:underline" href={`/customers/${customer.id}`}>{customer.display_name}</Link> : "New — created on conversion" },
                { label: "Contact", value: b.contact_name },
                { label: "E-mail", value: b.contact_email ? <a className="text-voltage-600 hover:underline" href={`mailto:${b.contact_email}`}>{b.contact_email}</a> : null },
                { label: "Phone", value: b.contact_phone ? <a className="text-voltage-600 hover:underline" href={`tel:${b.contact_phone}`}>{b.contact_phone}</a> : null },
                { label: "Company", value: b.company_name },
                { label: "Customer type", value: b.customer_type ? humanize(b.customer_type) : null },
                { label: "Lead", value: b.lead_id ? <Link className="text-voltage-600 hover:underline" href={`/customers/pipeline/${b.lead_id}`}>Open lead</Link> : null },
                { label: "Received", value: dateTime(b.created_at) },
              ]} />
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title="Notes" />
            <PanelBody className="space-y-3">
              <div><p className="eyebrow">Client notes</p><p className="mt-1 whitespace-pre-wrap text-sm">{b.notes ?? <span className="text-neutral-400">—</span>}</p></div>
              <BriefNotes briefId={b.id} internalNotes={b.internal_notes} canWrite={canWrite} />
            </PanelBody>
          </Panel>
        </div>
      </div>
    </>
  );
}
