import "server-only";
import { hasServiceRole } from "@/lib/env";
import { supabaseService } from "@/lib/supabase/server";
import { emailProvider, NoProviderError, type EmailMessage } from "./provider";
import { inngest } from "@/server/jobs/client";

export interface QueueEmailInput extends EmailMessage {
  template?: string;
  entityType?: string;
  entityId?: string;
  notificationId?: string;
  payload?: Record<string, unknown>;
}

/**
 * Records the email in email_logs and asks the background worker to send it.
 * Falls back to sending inline when Inngest is not configured (local dev).
 */
export async function queueEmail(input: QueueEmailInput): Promise<string> {
  if (!hasServiceRole()) throw new Error("Email requires the service role key");
  const svc = supabaseService();
  const { data, error } = await svc.from("email_logs").insert({
    to_email: Array.isArray(input.to) ? input.to.join(",") : input.to, cc: input.cc ?? null, subject: input.subject, template: input.template ?? null,
    status: "QUEUED", entity_type: input.entityType ?? null, entity_id: input.entityId ?? null, notification_id: input.notificationId ?? null,
    payload: { html: input.html, text: input.text ?? null, replyTo: input.replyTo ?? null, ...(input.payload ?? {}) } as never,
  }).select("id").single();
  if (error || !data) throw new Error(error?.message ?? "Could not record email");
  if (process.env.INNGEST_EVENT_KEY || process.env.NODE_ENV === "development") {
    try { await inngest.send({ name: "notification/email.requested", data: { emailLogId: data.id } }); return data.id; } catch { /* fall through to inline */ }
  }
  await deliverEmail(data.id);
  return data.id;
}

/** Sends one queued email_logs row through the provider and records the outcome. Idempotent. */
export async function deliverEmail(emailLogId: string): Promise<"SENT" | "FAILED" | "SKIPPED_NO_PROVIDER" | "ALREADY_SENT"> {
  const svc = supabaseService();
  const { data: log } = await svc.from("email_logs").select("*").eq("id", emailLogId).maybeSingle();
  if (!log) throw new Error(`email_logs ${emailLogId} not found`);
  if (log.status === "SENT") return "ALREADY_SENT";
  const payload = (log.payload ?? {}) as { html?: string; text?: string | null; replyTo?: string | null };
  try {
    const res = await emailProvider().send({ to: log.to_email.split(","), cc: log.cc ?? undefined, subject: log.subject, html: payload.html ?? "", text: payload.text ?? undefined, replyTo: payload.replyTo ?? undefined });
    await svc.from("email_logs").update({ status: "SENT", provider: emailProvider().name, provider_message_id: res.id, sent_at: new Date().toISOString(), attempts: (log.attempts ?? 0) + 1 }).eq("id", emailLogId);
    return "SENT";
  } catch (e) {
    const skipped = e instanceof NoProviderError;
    await svc.from("email_logs").update({ status: skipped ? "SKIPPED_NO_PROVIDER" : "FAILED", provider: emailProvider().name, error: (e as Error).message, attempts: (log.attempts ?? 0) + 1 }).eq("id", emailLogId);
    if (!skipped) throw e;
    return "SKIPPED_NO_PROVIDER";
  }
}
