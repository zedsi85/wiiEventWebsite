import "server-only";
import type { TablesUpdate, TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated, type Paginated } from "@wiievent/shared/pagination";
import type { identity } from "@wiievent/validation";
import type { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import { hasServiceRole, publicEnv } from "@/lib/env";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";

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
export async function createUser(db: TypedSupabaseClient, input: z.output<typeof identity.createUser>, actorId: string): Promise<UserRow> {
  if (!hasServiceRole()) throw errors.integrationUnavailable("Supabase service role (needed to create users)");
  const svc = supabaseService();
  const meta = { full_name: input.fullName };
  let userId: string;
  if (input.password) {
    const { data, error } = await svc.auth.admin.createUser({ email: input.email, password: input.password, email_confirm: true, user_metadata: meta, phone: input.phone });
    if (error) throw errors.conflict(error.message);
    userId = data.user.id;
  } else {
    const { data, error } = await svc.auth.admin.inviteUserByEmail(input.email, { data: meta, redirectTo: `${publicEnv().NEXT_PUBLIC_APP_URL}/auth/callback?next=/system/profile` });
    if (error) throw errors.conflict(error.message);
    userId = data.user.id;
  }
  await svc.from("profiles").update({ full_name: input.fullName, phone: input.phone ?? null, job_title: input.jobTitle ?? null }).eq("id", userId);
  throwIfError(await db.from("user_roles").insert(input.roleIds.map((roleId) => ({ user_id: userId, role_id: roleId, granted_by: actorId }))));
  return getUser(db, userId);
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
