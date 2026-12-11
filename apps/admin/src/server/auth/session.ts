import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { supabaseServer } from "@/lib/supabase/server";
import { hasAnyPermission, hasPermission, type Actor, type ActorRole } from "@/lib/permissions";

export { hasAnyPermission, hasPermission };
export type { Actor, ActorRole };

export interface Session {
  db: TypedSupabaseClient;
  actor: Actor;
}

interface ProfileRpc {
  id: string; email: string; fullName: string; avatarUrl: string | null; jobTitle: string | null; locale: string; timezone: string;
  isActive: boolean; roles: ActorRole[]; permissions: string[];
}

/** Resolve the signed-in user and their profile/permissions. Cached per request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const db = await supabaseServer();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await db.rpc("my_profile");
  if (error || !data) return null;
  const p = data as unknown as ProfileRpc;
  if (!p.isActive) return null;
  return {
    db,
    actor: {
      userId: p.id, email: p.email, fullName: p.fullName, avatarUrl: p.avatarUrl, jobTitle: p.jobTitle, locale: p.locale, timezone: p.timezone,
      isActive: p.isActive, roles: p.roles ?? [], permissions: p.permissions ?? [],
    },
  };
});

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) throw errors.unauthenticated();
  return s;
}

export async function requirePermission(...codes: string[]): Promise<Session> {
  const s = await requireSession();
  // Pages only: a refused page shows a plain "no access" screen instead of the generic error screen.
  if (codes.length && !hasAnyPermission(s.actor, codes)) redirect(`/no-access?need=${encodeURIComponent(codes.join(","))}`);
  return s;
}
