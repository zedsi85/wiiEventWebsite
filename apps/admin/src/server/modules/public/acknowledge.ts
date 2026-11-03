import "server-only";
import { formatTunisDate } from "@wiievent/shared/dates";
import { supabaseService } from "@/lib/supabase/server";
import { queueEmail } from "@/server/email/send";
import { templates } from "@/server/email/templates";
import { inngest } from "@/server/jobs/client";

/** Inngest is used when an event key is configured (cloud) or a dev server is declared (INNGEST_DEV). */
export function inngestConfigured(): boolean {
  return Boolean(process.env.INNGEST_EVENT_KEY) || process.env.INNGEST_DEV === "1" || process.env.INNGEST_DEV === "true";
}

async function alreadyAcknowledged(entityType: string, entityId: string, template: string): Promise<boolean> {
  const { data } = await supabaseService().from("email_logs").select("id").eq("entity_type", entityType).eq("entity_id", entityId).eq("template", template).limit(1);
  return Boolean(data?.length);
}

/** Inline equivalent of the `rental-request-received` Inngest function (used when Inngest is not configured). */
export async function acknowledgeRentalRequestInline(requestId: string): Promise<string | null> {
  if (await alreadyAcknowledged("rental_request", requestId, "rentalRequestAck")) return null;
  const { data: r } = await supabaseService().from("rental_requests")
    .select("request_number,contact_name,contact_email,starts_at,ends_at,rental_request_items(quantity,sort_order,equipment(name))")
    .eq("id", requestId).maybeSingle();
  if (!r?.contact_email) return null;
  const items = [...(r.rental_request_items ?? [])].sort((a, b) => a.sort_order - b.sort_order)
    .map((i) => ({ name: (i.equipment as { name: string } | null)?.name ?? "Item", quantity: i.quantity }));
  const t = templates.rentalRequestAck({ contactName: r.contact_name, requestNumber: r.request_number, startsAt: formatTunisDate(r.starts_at), endsAt: formatTunisDate(r.ends_at), items });
  return queueEmail({ to: r.contact_email, subject: t.subject, html: t.html, template: "rentalRequestAck", entityType: "rental_request", entityId: requestId });
}

/** Inline equivalent of the `event-brief-received` Inngest function. */
export async function acknowledgeEventBriefInline(briefId: string): Promise<string | null> {
  if (await alreadyAcknowledged("event_brief", briefId, "eventBriefAck")) return null;
  const { data: b } = await supabaseService().from("event_briefs").select("brief_number,contact_name,contact_email,title").eq("id", briefId).maybeSingle();
  if (!b?.contact_email) return null;
  const t = templates.eventBriefAck({ contactName: b.contact_name, briefNumber: b.brief_number, title: b.title });
  return queueEmail({ to: b.contact_email, subject: t.subject, html: t.html, template: "eventBriefAck", entityType: "event_brief", entityId: briefId });
}

/**
 * Fire the "received" event for a website submission. With Inngest configured the background
 * function sends the acknowledgement (event id de-duplicates replays); otherwise — or if the
 * send fails — the acknowledgement is queued inline so an email_logs row always exists.
 * Never throws: the submission is already persisted.
 */
export async function acknowledgeSubmission(kind: "rental" | "brief", id: string): Promise<"inngest" | "inline" | "failed"> {
  if (inngestConfigured()) {
    try {
      if (kind === "rental") await inngest.send({ id: `rental-request-received-${id}`, name: "rental/request.received", data: { requestId: id } });
      else await inngest.send({ id: `event-brief-received-${id}`, name: "event/brief.received", data: { briefId: id } });
      return "inngest";
    } catch (e) {
      console.warn(`[public] inngest send failed, acknowledging inline: ${(e as Error).message}`);
    }
  }
  try {
    if (kind === "rental") await acknowledgeRentalRequestInline(id);
    else await acknowledgeEventBriefInline(id);
    return "inline";
  } catch (e) {
    console.error(`[public] acknowledgement failed for ${kind} ${id}:`, e);
    return "failed";
  }
}
