import "server-only";
import type { TypedSupabaseClient } from "@wiievent/database";
import type { Actor } from "@/server/auth/session";

export interface ActivityInput {
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string;
}

/** Writes a user_activity_logs row for the acting user. Never throws (logging must not break requests). */
export async function recordActivity(db: TypedSupabaseClient, actor: Actor | null, input: ActivityInput): Promise<void> {
  if (!actor) return;
  try {
    const { error } = await db.from("user_activity_logs").insert({
      user_id: actor.userId,
      action: input.action,
      entity_type: input.entityType ?? null,
      entity_id: input.entityId ?? null,
      metadata: (input.metadata ?? {}) as never,
      ip_address: input.ip ?? null,
      user_agent: input.userAgent?.slice(0, 500) ?? null,
      request_id: input.requestId ?? null,
    });
    if (error) console.warn("[audit] failed:", error.message);
  } catch (e) {
    console.warn("[audit] failed:", e);
  }
}
