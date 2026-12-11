import { inngest } from "./client";
import { supabaseService } from "@/lib/supabase/server";
import { deliverEmail, queueEmail } from "@/server/email/send";
import { templates } from "@/server/email/templates";
import { publicEnv, serverEnv } from "@/lib/env";
import { generateDocument } from "@/server/pdf/generate";

/** Expire HELD reservations past their expiry (every 5 minutes). */
export const expireHolds = inngest.createFunction(
  { id: "inventory-expire-holds", name: "Inventory: expire held reservations" },
  { cron: "*/5 * * * *" },
  async ({ step }) => {
    const expired = await step.run("expire", async () => {
      const { data, error } = await supabaseService().rpc("expire_held_reservations");
      if (error) throw new Error(error.message);
      return data as number;
    });
    return { expired };
  },
);

/** Daily operational digest: upcoming deliveries/events, task deadlines, overdue invoices, maintenance alerts (06:00 Africa/Tunis). */
export const dailyOperations = inngest.createFunction(
  { id: "notifications-daily-operations", name: "Notifications: daily operations" },
  { cron: "TZ=Africa/Tunis 0 6 * * *" },
  async ({ step }) => {
    await step.run("expire-overdue-quotations", async () => {
      // Quotations past their validity date can no longer be accepted; mark them EXPIRED so lists show it.
      const { data, error } = await supabaseService().rpc("expire_overdue_quotations" as never);
      if (error) throw new Error(error.message);
      return data as unknown as number;
    });
    const summary = await step.run("run-scheduled-notifications", async () => {
      const { data, error } = await supabaseService().rpc("run_scheduled_notifications");
      if (error) throw new Error(error.message);
      return data as Record<string, number>;
    });
    await step.sendEvent("dispatch-emails", { name: "notification/email.requested", data: { emailLogId: "dispatch-pending" } });
    return summary;
  },
);

/** Turn in-app notifications that requested an email into email_logs rows (every 2 minutes), then send queued emails. */
export const dispatchNotificationEmails = inngest.createFunction(
  { id: "notifications-dispatch-emails", name: "Notifications: dispatch e-mails" },
  [{ cron: "*/2 * * * *" }, { event: "notification/email.requested" }],
  async ({ event, step }) => {
    const svc = supabaseService();
    const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
    const created = await step.run("create-email-logs", async () => {
      const { data: pending } = await svc.from("notifications").select("id,title,body,url,recipient_id,profiles!notifications_recipient_id_fkey(email,is_active)").eq("email_requested", true).is("email_log_id", null).limit(50);
      let n = 0;
      for (const notif of pending ?? []) {
        const profile = notif.profiles as unknown as { email: string; is_active: boolean } | null;
        if (!profile?.is_active) { await svc.from("notifications").update({ email_requested: false }).eq("id", notif.id); continue; }
        const t = templates.internalNotification({ title: notif.title, body: notif.body ?? undefined, url: notif.url ? `${appUrl}${notif.url}` : undefined });
        const { data: log } = await svc.from("email_logs").insert({ to_email: profile.email, subject: t.subject, template: "internalNotification", status: "QUEUED", notification_id: notif.id, payload: { html: t.html } as never }).select("id").single();
        if (log) { await svc.from("notifications").update({ email_log_id: log.id }).eq("id", notif.id); n++; }
      }
      return n;
    });
    const requested = "emailLogId" in event.data ? event.data.emailLogId : undefined;
    const specific = requested && requested !== "dispatch-pending" ? [requested] : [];
    const sent = await step.run("send-queued", async () => {
      const { data: queued } = specific.length
        ? await svc.from("email_logs").select("id").in("id", specific)
        : await svc.from("email_logs").select("id").in("status", ["QUEUED", "FAILED"]).lt("attempts", 3).order("created_at").limit(50);
      const results: Record<string, number> = {};
      for (const row of queued ?? []) {
        try { const r = await deliverEmail(row.id); results[r] = (results[r] ?? 0) + 1; }
        catch { results.FAILED = (results.FAILED ?? 0) + 1; }
      }
      return results;
    });
    return { created, sent };
  },
);

/** Customer acknowledgement for website rental requests. */
export const rentalRequestReceived = inngest.createFunction(
  { id: "rental-request-received", name: "Rental: acknowledge website request" },
  { event: "rental/request.received" },
  async ({ event, step }) => {
    return step.run("send-ack", async () => {
      const svc = supabaseService();
      const { data: r } = await svc.from("rental_requests").select("request_number,contact_name,contact_email,starts_at,ends_at,rental_request_items(quantity,equipment(name))").eq("id", event.data.requestId).maybeSingle();
      if (!r?.contact_email) return { skipped: "no email" };
      const fmt = (d: string) => new Date(d).toLocaleDateString("fr-TN", { timeZone: serverEnv().APP_TIMEZONE, day: "2-digit", month: "2-digit", year: "numeric" });
      const t = templates.rentalRequestAck({ contactName: r.contact_name, requestNumber: r.request_number, startsAt: fmt(r.starts_at), endsAt: fmt(r.ends_at), items: (r.rental_request_items ?? []).map((i) => ({ name: (i.equipment as { name: string } | null)?.name ?? "Item", quantity: i.quantity })) });
      const id = await queueEmail({ to: r.contact_email, subject: t.subject, html: t.html, template: "rentalRequestAck", entityType: "rental_request", entityId: event.data.requestId });
      return { emailLogId: id };
    });
  },
);

export const eventBriefReceived = inngest.createFunction(
  { id: "event-brief-received", name: "Events: acknowledge website brief" },
  { event: "event/brief.received" },
  async ({ event, step }) => {
    return step.run("send-ack", async () => {
      const svc = supabaseService();
      const { data: b } = await svc.from("event_briefs").select("brief_number,contact_name,contact_email,title").eq("id", event.data.briefId).maybeSingle();
      if (!b?.contact_email) return { skipped: "no email" };
      const t = templates.eventBriefAck({ contactName: b.contact_name, briefNumber: b.brief_number, title: b.title });
      const id = await queueEmail({ to: b.contact_email, subject: t.subject, html: t.html, template: "eventBriefAck", entityType: "event_brief", entityId: event.data.briefId });
      return { emailLogId: id };
    });
  },
);

/** Asynchronous PDF generation (proposals, quotations, invoices, pick lists…). */
export const generateDocumentJob = inngest.createFunction(
  { id: "document-generate", name: "Documents: generate PDF", retries: 2 },
  { event: "document/generate.requested" },
  async ({ event, step }) => step.run("render", () => generateDocument(event.data.kind, event.data.entityId, event.data.actorId)),
);

export const functions = [expireHolds, dailyOperations, dispatchNotificationEmails, rentalRequestReceived, eventBriefReceived, generateDocumentJob];
