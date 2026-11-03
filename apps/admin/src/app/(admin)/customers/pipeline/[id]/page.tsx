import Link from "next/link";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { getLead } from "@/server/modules/crm/service";
import { date, dateTime, money } from "@/lib/format";
import { LeadActions, LeadActivityForm } from "./lead-actions";

export const dynamic = "force-dynamic";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("crm.leads.read");
  const lead = await getLead(db, id);
  const canWrite = hasPermission(actor, "crm.leads.write");
  const customer = lead.customer as { id: string; display_name: string; customer_number: string; email: string | null; phone: string | null } | null;
  const owner = lead.owner as { id: string; full_name: string } | null;
  const activities = (lead.lead_activities as { id: string; type: string; body: string | null; from_status: string | null; to_status: string | null; occurred_at: string; due_at: string | null; author: { full_name: string } | null }[]).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  return (
    <>
      <PageHeader
        crumbs={[{ label: "CRM pipeline", href: "/customers/pipeline" }, { label: lead.lead_number }]}
        eyebrow={`${lead.lead_number} · ${lead.division === "RENTAL" ? "Rental" : "Event production"}`}
        title={lead.title}
        meta={<><Badge tone={statusTone(lead.status)}>{humanize(lead.status)}</Badge><Badge tone="neutral">{humanize(lead.source)}</Badge></>}
        actions={canWrite ? <LeadActions lead={{ id: lead.id, status: lead.status, division: lead.division, convertedEventProjectId: lead.converted_event_project_id, convertedRentalRequestId: lead.converted_rental_request_id }} /> : null}
      />
      <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Lead details" />
            <PanelBody>
              <DescriptionList columns={3} items={[
                { label: "Customer", value: customer ? <Link href={`/customers/${customer.id}`} className="text-voltage-600 hover:underline">{customer.display_name}</Link> : lead.company_name },
                { label: "Contact", value: [lead.contact_name, lead.contact_email, lead.contact_phone].filter(Boolean).join(" · ") || null },
                { label: "Owner", value: owner?.full_name },
                { label: "Event date", value: lead.event_date ? date(lead.event_date) : null },
                { label: "Estimated value", value: lead.estimated_value ? money(lead.estimated_value, lead.currency) : null },
                { label: "Probability", value: lead.probability != null ? `${lead.probability} %` : null },
                { label: "Next action", value: lead.next_action_at ? dateTime(lead.next_action_at) : null },
                { label: "Created", value: dateTime(lead.created_at) },
                { label: "Closed", value: lead.closed_at ? dateTime(lead.closed_at) : null },
              ]} />
              {lead.description ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{lead.description}</p> : null}
              {lead.lost_reason ? <p className="mt-3 text-sm text-danger-500">Lost: {lead.lost_reason}</p> : null}
              {lead.converted_event_project_id ? <p className="mt-3 text-sm"><Link href={`/events/projects/${lead.converted_event_project_id}`} className="font-semibold text-voltage-600 hover:underline">Open event project →</Link></p> : null}
              {lead.converted_rental_request_id ? <p className="mt-3 text-sm"><Link href={`/rental/requests/${lead.converted_rental_request_id}`} className="font-semibold text-voltage-600 hover:underline">Open rental request →</Link></p> : null}
            </PanelBody>
          </Panel>
        </div>
        <Panel>
          <PanelHeader title="Activity" description="Calls, e-mails, meetings and stage changes." />
          <PanelBody>
            {canWrite ? <LeadActivityForm leadId={lead.id} /> : null}
            <ol className="mt-4 space-y-3">
              {activities.map((a) => (
                <li key={a.id} className="rounded-[14px] border border-line p-3">
                  <p className="flex items-center justify-between text-[11px] text-muted"><span>{humanize(a.type)}{a.author ? ` · ${a.author.full_name}` : ""}</span><span>{dateTime(a.occurred_at)}</span></p>
                  {a.type === "STATUS_CHANGE" ? <p className="mt-1 text-sm">{humanize(a.from_status ?? "")} → <strong>{humanize(a.to_status ?? "")}</strong></p> : <p className="mt-1 whitespace-pre-wrap text-sm">{a.body}</p>}
                  {a.due_at ? <p className="mt-1 text-xs text-warning-500">Due {dateTime(a.due_at)}</p> : null}
                </li>
              ))}
              {activities.length === 0 ? <li className="text-sm text-muted">No activity yet.</li> : null}
            </ol>
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
