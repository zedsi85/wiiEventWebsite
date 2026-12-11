import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { TablesUpdate, TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated, type Paginated } from "@wiievent/shared/pagination";
import type { identity } from "@wiievent/validation";
import type { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import { hasServiceRole, publicEnv } from "@/lib/env";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";
import { emailProvider, NoProviderError } from "@/server/email/provider";
import { templates } from "@/server/email/templates";

export interface UserRow {
  id: string; email: string; fullName: string; phone: string | null; jobTitle: string | null; avatarUrl: string | null; isActive: boolean; lastSeenAt: string | null; createdAt: string;
  roles: { id: string; code: string; name: string }[];
}

interface ProfileSelect {
  id: string; email: string; full_name: string; phone: string | null; job_title: string | null; avatar_url: string | null; is_active: boolean; last_seen_at: string | null; created_at: string;
  user_roles: { roles: { id: string; code: string; name: string } | null }[] | null;
}

function mapUser(p: ProfileSelect): UserRow {
  return {
    id: p.id, email: p.email, fullName: p.full_name, phone: p.phone, jobTitle: p.job_title, avatarUrl: p.avatar_url, isActive: p.is_active, lastSeenAt: p.last_seen_at, createdAt: p.created_at,
    roles: (p.user_roles ?? []).map((ur) => ur.roles).filter((r): r is { id: string; code: string; name: string } => Boolean(r)),
  };
}

// user_roles has two FKs to profiles (user_id, granted_by): disambiguate the join.
const USER_SELECT = "id,email,full_name,phone,job_title,avatar_url,is_active,last_seen_at,created_at,user_roles!user_roles_user_id_fkey(roles(id,code,name))";

export async function listUsers(db: TypedSupabaseClient, q: z.output<typeof identity.listUsersQuery>): Promise<Paginated<UserRow>> {
  let query = db.from("profiles").select(USER_SELECT, { count: "exact" });
  if (q.q) query = query.or(`full_name.ilike.%${q.q}%,email.ilike.%${q.q}%`);
  if (q.active) query = query.eq("is_active", q.active === "true");
  query = applyPage(query, q, ["full_name", "email", "created_at", "last_seen_at"], "full_name");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  let rows = ((data ?? []) as unknown as ProfileSelect[]).map(mapUser);
  if (q.role) rows = rows.filter((u) => u.roles.some((r) => r.code === q.role));
  return paginated(rows, count ?? rows.length, q);
}

export async function getUser(db: TypedSupabaseClient, id: string): Promise<UserRow> {
  const { data, error } = await db.from("profiles").select(USER_SELECT).eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("User", id);
  return mapUser(data as unknown as ProfileSelect);
}

/** Creates the auth user through the service role (invite or password), then assigns roles. */
export async function createUser(db: TypedSupabaseClient, input: z.output<typeof identity.createUser>, actorId: string): Promise<UserRow & { linkEmail?: LinkEmailStatus }> {
  if (!hasServiceRole()) throw errors.integrationUnavailable("Supabase service role (needed to create users)");
  const svc = supabaseService();
  const meta = { full_name: input.fullName };
  let userId: string;
  let linkUrl: string | null = null;
  if (input.password) {
    const { data, error } = await svc.auth.admin.createUser({ email: input.email, password: input.password, email_confirm: true, user_metadata: meta, app_metadata: { password_set: true }, phone: input.phone });
    if (error) throw errors.conflict(error.message);
    userId = data.user.id;
  } else {
    const link = await issueAccessLink("invite", input.email, meta);
    userId = link.userId;
    linkUrl = link.url;
  }
  await svc.from("profiles").update({ full_name: input.fullName, phone: input.phone ?? null, job_title: input.jobTitle ?? null }).eq("id", userId);
  throwIfError(await db.from("user_roles").insert(input.roleIds.map((roleId) => ({ user_id: userId, role_id: roleId, granted_by: actorId }))));
  const user = await getUser(db, userId);
  // The account exists whatever happens to the email: the administrator is told when it could not be sent.
  return linkUrl ? { ...user, linkEmail: await emailAccessLink("invite", input.email, input.fullName, linkUrl, userId) } : user;
}

/* ───────────────────────── Invitation and password-reset links ───────────────────────── */

export type AccessLinkKind = "invite" | "recovery";
export type LinkEmailStatus = "SENT" | "NO_PROVIDER" | "FAILED";
/** Lifetime of a link, as configured in Supabase Auth (email OTP expiry). */
const ACCESS_LINK_HOURS = 1;

/**
 * Creates a one-time sign-in link with the service role. The link opens /auth/confirm on this application,
 * which exchanges the token for a session; Supabase's own mailer and its redirect are not involved.
 */
async function issueAccessLink(kind: AccessLinkKind, email: string, meta?: Record<string, unknown>): Promise<{ userId: string; url: string }> {
  const svc = supabaseService();
  const { data, error } = kind === "invite"
    ? await svc.auth.admin.generateLink({ type: "invite", email, options: { data: meta } })
    : await svc.auth.admin.generateLink({ type: "recovery", email });
  if (error || !data.user || !data.properties?.hashed_token) throw errors.conflict(error?.message ?? "Could not create the sign-in link");
  const url = new URL("/auth/confirm", publicEnv().NEXT_PUBLIC_APP_URL);
  url.searchParams.set("token_hash", data.properties.hashed_token);
  url.searchParams.set("type", kind);
  return { userId: data.user.id, url: url.toString() };
}

/** Sends the link straight through the provider; email_logs keeps a record without the link itself. */
async function emailAccessLink(kind: AccessLinkKind, email: string, fullName: string, url: string, userId: string): Promise<LinkEmailStatus> {
  const tpl = kind === "invite" ? templates.userInvite({ fullName, url, hours: ACCESS_LINK_HOURS }) : templates.passwordReset({ fullName, url, hours: ACCESS_LINK_HOURS });
  const svc = supabaseService();
  let status: LinkEmailStatus = "SENT";
  let messageId: string | null = null;
  let failure: string | null = null;
  try {
    messageId = (await emailProvider().send({ to: email, subject: tpl.subject, html: tpl.html })).id;
  } catch (e) {
    status = e instanceof NoProviderError ? "NO_PROVIDER" : "FAILED";
    failure = (e as Error).message;
    if (process.env.NODE_ENV === "development") console.info(`[dev] ${kind} link for ${email}: ${url}`);
  }
  await svc.from("email_logs").insert({
    to_email: email, subject: tpl.subject, template: kind === "invite" ? "user_invite" : "password_reset", entity_type: "profile", entity_id: userId,
    status: status === "SENT" ? "SENT" : status === "NO_PROVIDER" ? "SKIPPED_NO_PROVIDER" : "FAILED", provider: emailProvider().name, provider_message_id: messageId, error: failure,
    sent_at: status === "SENT" ? new Date().toISOString() : null, attempts: 1, payload: { html: "(one-time link, not stored)" } as never,
  });
  return status;
}

/**
 * Administrator action: emails a fresh link to a user. An account that never completed its invitation gets a
 * new invitation; any other account gets a password-reset link.
 */
export async function sendAccessLink(db: TypedSupabaseClient, id: string): Promise<{ kind: AccessLinkKind; linkEmail: LinkEmailStatus }> {
  if (!hasServiceRole()) throw errors.integrationUnavailable("Supabase service role (needed to create sign-in links)");
  const user = await getUser(db, id);
  if (!user.isActive) throw errors.conflict("This account is deactivated; reactivate it before sending a link");
  const { data } = await supabaseService().auth.admin.getUserById(id);
  if (!data.user) throw errors.notFound("User", id);
  const kind: AccessLinkKind = data.user.email_confirmed_at ? "recovery" : "invite";
  const link = await issueAccessLink(kind, user.email);
  return { kind, linkEmail: await emailAccessLink(kind, user.email, user.fullName, link.url, id) };
}

/**
 * Self-service "forgot password". Never reveals whether the address has an account: unknown and deactivated
 * addresses are silently ignored.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  if (!hasServiceRole()) return;
  const { data: profile } = await supabaseService().from("profiles").select("id,email,full_name,is_active").ilike("email", email.replace(/[\\%_]/g, "\\$&")).maybeSingle();
  if (!profile?.is_active) return;
  try {
    const link = await issueAccessLink("recovery", profile.email);
    await emailAccessLink("recovery", profile.email, profile.full_name, link.url, profile.id);
  } catch { /* same answer to the visitor either way */ }
}

/** Reads the sign-in methods of the current session from its (already verified) access token. */
async function sessionMethods(db: TypedSupabaseClient): Promise<{ method: string; timestamp: number }[]> {
  const { data } = await db.auth.getSession();
  const payload = data.session?.access_token.split(".")[1];
  if (!payload) return [];
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { amr?: { method: string; timestamp: number }[] };
    return Array.isArray(claims.amr) ? claims.amr : [];
  } catch { return []; }
}

const LINK_METHODS = ["otp", "recovery", "invite", "magiclink"];
const LINK_SESSION_SECONDS = 3600;

/**
 * True when this session was opened from an emailed link less than an hour ago: the holder proved access to
 * the mailbox, so a new password may be chosen without the current one. Call only after auth.getUser().
 */
export async function signedInFromLink(db: TypedSupabaseClient): Promise<boolean> {
  const now = Date.now() / 1000;
  return (await sessionMethods(db)).some((m) => LINK_METHODS.includes(m.method) && now - m.timestamp < LINK_SESSION_SECONDS);
}

export async function updateUser(db: TypedSupabaseClient, id: string, input: z.output<typeof identity.updateUser>, actorId: string): Promise<UserRow> {
  const patch: TablesUpdate<"profiles"> = {};
  if (input.fullName !== undefined) patch.full_name = input.fullName;
  if (input.phone !== undefined) patch.phone = input.phone;
  if (input.jobTitle !== undefined) patch.job_title = input.jobTitle;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  if (Object.keys(patch).length) {
    const { error } = await db.from("profiles").update(patch).eq("id", id);
    if (error) throw errors.forbidden(error.message);
  }
  if (input.roleIds) {
    if (id === actorId && !input.roleIds.length) throw errors.validation("You cannot remove all of your own roles");
    throwIfError(await db.from("user_roles").delete().eq("user_id", id));
    if (input.roleIds.length) throwIfError(await db.from("user_roles").insert(input.roleIds.map((roleId) => ({ user_id: id, role_id: roleId, granted_by: actorId }))));
  }
  if (input.isActive === false && hasServiceRole()) {
    // Revoke sessions of deactivated users immediately.
    await supabaseService().auth.admin.signOut(id, "global").catch(() => undefined);
  }
  return getUser(db, id);
}

/**
 * An account that joined through an invitation link has no password until it sets one here; every other
 * account must prove the current password before changing it.
 */
export function needsFirstPassword(user: { invited_at?: string | null; app_metadata?: Record<string, unknown> | null }): boolean {
  return Boolean(user.invited_at) && user.app_metadata?.password_set !== true;
}

export async function changeOwnPassword(db: TypedSupabaseClient, input: z.output<typeof identity.changePassword>): Promise<{ changed: true }> {
  const { data: auth } = await db.auth.getUser();
  const user = auth.user;
  if (!user?.email) throw errors.unauthenticated();
  const invited = needsFirstPassword(user);
  const first = invited || (await signedInFromLink(db));
  if (!first) {
    if (!input.currentPassword) throw errors.validation("Enter your current password");
    if (input.currentPassword === input.newPassword) throw errors.validation("The new password must be different from the current one");
    // Checked on a throwaway client so the browser session is untouched whatever the outcome.
    const env = publicEnv();
    const probe = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await probe.auth.signInWithPassword({ email: user.email, password: input.currentPassword });
    if (error) throw errors.validation("The current password is incorrect");
  }
  const { error } = await db.auth.updateUser({ password: input.newPassword });
  if (error) throw errors.validation(error.message);
  if (invited && hasServiceRole()) {
    await supabaseService().auth.admin.updateUserById(user.id, { app_metadata: { ...(user.app_metadata ?? {}), password_set: true } });
  }
  return { changed: true };
}

export async function updateOwnProfile(db: TypedSupabaseClient, userId: string, input: z.output<typeof identity.updateMe>): Promise<UserRow> {
  const patch: TablesUpdate<"profiles"> = {};
  if (input.fullName !== undefined) patch.full_name = input.fullName;
  if (input.phone !== undefined) patch.phone = input.phone;
  if (input.jobTitle !== undefined) patch.job_title = input.jobTitle;
  if (Object.keys(patch).length) throwIfError(await db.from("profiles").update(patch).eq("id", userId));
  return getUser(db, userId);
}

export interface RoleRow { id: string; code: string; name: string; description: string | null; isSystem: boolean; permissions: string[]; userCount: number }

export async function listRoles(db: TypedSupabaseClient): Promise<RoleRow[]> {
  const { data, error } = await db.from("roles").select("id,code,name,description,is_system,role_permissions(permissions(code)),user_roles(user_id)").order("name");
  if (error) throw errors.internal(error.message);
  return (data ?? []).map((r) => ({
    id: r.id, code: r.code, name: r.name, description: r.description, isSystem: r.is_system,
    permissions: (r.role_permissions ?? []).map((rp) => (rp.permissions as { code: string } | null)?.code).filter((c): c is string => Boolean(c)).sort(),
    userCount: (r.user_roles ?? []).length,
  }));
}

export async function listPermissions(db: TypedSupabaseClient) {
  const { data, error } = await db.from("permissions").select("id,code,domain,description").order("code");
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

async function setRolePermissions(db: TypedSupabaseClient, roleId: string, codes: string[]) {
  const { data: perms } = await db.from("permissions").select("id,code").in("code", codes);
  const found = new Set((perms ?? []).map((p) => p.code));
  const missing = codes.filter((c) => !found.has(c));
  if (missing.length) throw errors.validation("Unknown permission codes", { missing });
  throwIfError(await db.from("role_permissions").delete().eq("role_id", roleId));
  if (perms?.length) throwIfError(await db.from("role_permissions").insert(perms.map((p) => ({ role_id: roleId, permission_id: p.id }))));
}

export async function createRole(db: TypedSupabaseClient, input: z.output<typeof identity.createRole>): Promise<RoleRow> {
  const { data, error } = await db.from("roles").insert({ code: input.code, name: input.name, description: input.description ?? null }).select("id").single();
  if (error) throw errors.conflict(error.message);
  await setRolePermissions(db, data.id, input.permissionCodes);
  return (await listRoles(db)).find((r) => r.id === data.id)!;
}

export async function updateRole(db: TypedSupabaseClient, id: string, input: z.output<typeof identity.updateRole>): Promise<RoleRow> {
  const patch: TablesUpdate<"roles"> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (Object.keys(patch).length) throwIfError(await db.from("roles").update(patch).eq("id", id));
  if (input.permissionCodes) await setRolePermissions(db, id, input.permissionCodes);
  const role = (await listRoles(db)).find((r) => r.id === id);
  if (!role) throw errors.notFound("Role", id);
  return role;
}

export async function deleteRole(db: TypedSupabaseClient, id: string): Promise<void> {
  const { data: role } = await db.from("roles").select("is_system").eq("id", id).maybeSingle();
  if (!role) throw errors.notFound("Role", id);
  if (role.is_system) throw errors.conflict("System roles cannot be deleted");
  throwIfError(await db.from("roles").delete().eq("id", id));
}

export async function listActivity(db: TypedSupabaseClient, q: z.output<typeof identity.activityLogQuery>) {
  let query = db.from("user_activity_logs").select("id,user_id,action,entity_type,entity_id,metadata,ip_address,request_id,created_at,profiles(full_name,email)", { count: "exact" });
  if (q.userId) query = query.eq("user_id", q.userId);
  if (q.action) query = query.ilike("action", `${q.action}%`);
  if (q.entityType) query = query.eq("entity_type", q.entityType);
  if (q.entityId) query = query.eq("entity_id", q.entityId);
  if (q.q) query = query.or(`action.ilike.%${q.q}%,entity_type.ilike.%${q.q}%`);
  query = applyPage(query, q, ["created_at", "action"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export interface AuditRow {
  id: number; occurred_at: string; actor_id: string | null; actor_role: string | null; actor_name: string | null; table_name: string; row_id: string; operation: string;
  changed_columns: string[] | null; old_data: unknown; new_data: unknown; request_id: string | null;
}

export async function listAudit(db: TypedSupabaseClient, q: { page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; q?: string; table?: string; rowId?: string; actorId?: string }): Promise<Paginated<AuditRow>> {
  let query = db.from("audit_logs").select("id,occurred_at,actor_id,actor_role,table_name,row_id,operation,changed_columns,old_data,new_data,request_id", { count: "exact" });
  if (q.table) query = query.eq("table_name", q.table);
  if (q.rowId) query = query.eq("row_id", q.rowId);
  if (q.actorId) query = query.eq("actor_id", q.actorId);
  if (q.q) query = query.or(`table_name.ilike.%${q.q}%,row_id.ilike.%${q.q}%`);
  query = applyPage(query, q, ["occurred_at", "table_name"], "occurred_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  const actorIds = [...new Set((data ?? []).map((r) => r.actor_id).filter((x): x is string => Boolean(x)))];
  const names = new Map<string, string>();
  if (actorIds.length) {
    const { data: profiles } = await db.from("profiles").select("id,full_name").in("id", actorIds);
    for (const p of profiles ?? []) names.set(p.id, p.full_name);
  }
  return paginated((data ?? []).map((r) => ({ ...r, actor_name: r.actor_id ? names.get(r.actor_id) ?? null : null })), count ?? 0, q);
}

export async function listSettings(db: TypedSupabaseClient) {
  const { data, error } = await db.from("settings").select("key,value,description,is_public,updated_at,updated_by").order("key");
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

export async function updateSetting(db: TypedSupabaseClient, key: string, value: unknown, actorId: string) {
  const { data, error } = await db.from("settings").update({ value: value as never, updated_by: actorId, updated_at: new Date().toISOString() }).eq("key", key).select("key,value,description,is_public,updated_at").maybeSingle();
  if (error) throw errors.forbidden(error.message);
  if (!data) throw errors.notFound("Setting", key);
  return data;
}
