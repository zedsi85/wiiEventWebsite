import { z } from "zod";
import { identity, idParam, pageQuery, uuid } from "@wiievent/validation";
import { errors } from "@wiievent/shared/errors";
import { defineRoute } from "@/server/http/route";
import { throwIfError } from "@/server/http/errors";
import * as svc from "./service";

const tags = ["identity"];

export const listUsers = defineRoute({
  method: "GET", path: "/api/v1/users", summary: "List users", tags, permission: "identity.users.read", query: identity.listUsersQuery,
  handler: ({ db, query }) => svc.listUsers(db, query),
});

export const createUser = defineRoute({
  method: "POST", path: "/api/v1/users", summary: "Create a user (invite or with password) and assign roles", tags, permission: "identity.users.write", body: identity.createUser, idempotent: true,
  audit: { action: "user.create", entityType: "profile" },
  handler: ({ db, body, actor }) => svc.createUser(db, body, actor!.userId),
});

export const getUser = defineRoute({
  method: "GET", path: "/api/v1/users/{id}", summary: "Get a user", tags, permission: "identity.users.read", params: idParam,
  handler: ({ db, params }) => svc.getUser(db, params.id),
});

export const updateUser = defineRoute({
  method: "PATCH", path: "/api/v1/users/{id}", summary: "Update a user, their status or roles", tags, permission: "identity.users.write", params: idParam, body: identity.updateUser,
  audit: { action: "user.update", entityType: "profile" },
  handler: ({ db, params, body, actor }) => svc.updateUser(db, params.id, body, actor!.userId),
});

export const sendUserAccessLink = defineRoute({
  method: "POST", path: "/api/v1/users/{id}/access-link", summary: "Email a new invitation (account never activated) or a password-reset link to a user", tags, permission: "identity.users.write", params: idParam,
  rateLimit: { limit: 10, windowSeconds: 600, keyBy: "user" },
  audit: { action: "user.access_link.send", entityType: "profile" },
  handler: ({ db, params }) => svc.sendAccessLink(db, params.id),
});

export const me = defineRoute({
  method: "GET", path: "/api/v1/users/me", summary: "Current user profile, roles and permissions", tags,
  handler: async ({ actor }) => actor,
});

export const updateMe = defineRoute({
  method: "PATCH", path: "/api/v1/users/me", summary: "Update own profile", tags, body: identity.updateMe,
  handler: ({ db, body, actor }) => svc.updateOwnProfile(db, actor!.userId, body),
});

export const changeMyPassword = defineRoute({
  method: "POST", path: "/api/v1/users/me/password", summary: "Change own password (current password required unless the account never had one)", tags,
  body: identity.changePassword, rateLimit: { limit: 8, windowSeconds: 600, keyBy: "user" },
  audit: { action: "user.password.change", entityType: "user" },
  handler: ({ db, body }) => svc.changeOwnPassword(db, body),
});

export const listRoles = defineRoute({
  method: "GET", path: "/api/v1/roles", summary: "List roles with permissions", tags, permission: ["identity.roles.read", "identity.users.read"],
  handler: ({ db }) => svc.listRoles(db),
});

export const createRole = defineRoute({
  method: "POST", path: "/api/v1/roles", summary: "Create a role", tags, permission: "identity.roles.write", body: identity.createRole,
  audit: { action: "role.create", entityType: "role" },
  handler: ({ db, body }) => svc.createRole(db, body),
});

export const updateRole = defineRoute({
  method: "PATCH", path: "/api/v1/roles/{id}", summary: "Update a role and its permissions", tags, permission: "identity.roles.write", params: idParam, body: identity.updateRole,
  audit: { action: "role.update", entityType: "role" },
  handler: ({ db, params, body }) => svc.updateRole(db, params.id, body),
});

export const deleteRole = defineRoute({
  method: "DELETE", path: "/api/v1/roles/{id}", summary: "Delete a non-system role", tags, permission: "identity.roles.write", params: idParam,
  audit: { action: "role.delete", entityType: "role" },
  handler: async ({ db, params }) => { await svc.deleteRole(db, params.id); return { id: params.id, deleted: true }; },
});

export const listPermissions = defineRoute({
  method: "GET", path: "/api/v1/permissions", summary: "Permission catalog", tags, permission: ["identity.roles.read", "identity.users.read"],
  handler: ({ db }) => svc.listPermissions(db),
});

export const listActivity = defineRoute({
  method: "GET", path: "/api/v1/activity", summary: "User activity logs", tags, permission: "identity.activity.read", query: identity.activityLogQuery,
  handler: ({ db, query }) => svc.listActivity(db, query),
});

export const listAudit = defineRoute({
  method: "GET", path: "/api/v1/audit", summary: "Row-level audit logs", tags, permission: "system.audit.read",
  query: pageQuery.extend({ table: z.string().optional(), rowId: z.string().optional(), actorId: uuid.optional() }),
  handler: ({ db, query }) => svc.listAudit(db, query),
});

export const listSettings = defineRoute({
  method: "GET", path: "/api/v1/settings", summary: "List settings", tags, permission: "system.settings.read",
  handler: ({ db }) => svc.listSettings(db),
});

export const updateSetting = defineRoute({
  method: "PUT", path: "/api/v1/settings/{key}", summary: "Replace a setting value", tags, permission: "system.settings.write",
  params: z.object({ key: z.string().regex(/^[a-z0-9_.]+$/) }), body: z.object({ value: z.unknown() }),
  audit: { action: "setting.update", entityType: "setting" },
  handler: ({ db, params, body, actor }) => svc.updateSetting(db, params.key, body.value, actor!.userId),
});

export const listNotifications = defineRoute({
  method: "GET", path: "/api/v1/notifications", summary: "My notifications", tags: ["notifications"],
  query: pageQuery.extend({ unread: z.enum(["true", "false"]).optional() }),
  handler: async ({ db, query }) => {
    let q = db.from("notifications").select("id,type,title,body,entity_type,entity_id,url,is_read,read_at,created_at", { count: "exact" });
    if (query.unread === "true") q = q.eq("is_read", false);
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await q.order("created_at", { ascending: false }).range(from, from + query.pageSize - 1);
    if (error) throw errors.internal(error.message);
    return { data: data ?? [], page: query.page, pageSize: query.pageSize, total: count ?? 0, totalPages: Math.max(1, Math.ceil((count ?? 0) / query.pageSize)) };
  },
});

export const markNotificationsRead = defineRoute({
  method: "POST", path: "/api/v1/notifications/read", summary: "Mark notifications as read (all when ids omitted)", tags: ["notifications"],
  body: z.object({ ids: z.array(uuid).optional() }),
  handler: async ({ db, body, actor }) => {
    let q = db.from("notifications").update({ is_read: true, read_at: new Date().toISOString() }, { count: "exact" }).eq("recipient_id", actor!.userId).eq("is_read", false);
    if (body.ids?.length) q = q.in("id", body.ids);
    const { error, count } = await q;
    if (error) throw errors.internal(error.message);
    return { updated: count ?? 0 };
  },
});

export const notificationPreferences = defineRoute({
  method: "PUT", path: "/api/v1/notifications/preferences", summary: "Update my notification preferences", tags: ["notifications"],
  body: z.object({ preferences: z.array(z.object({ type: z.string(), inApp: z.boolean(), email: z.boolean() })) }),
  handler: async ({ db, body, actor }) => {
    throwIfError(await db.from("notification_preferences").upsert(body.preferences.map((p) => ({ user_id: actor!.userId, type: p.type as never, in_app: p.inApp, email: p.email }))));
    return { saved: body.preferences.length };
  },
});

interface Hit { type: string; id: string; title: string; subtitle?: string; href: string }

export const search = defineRoute({
  method: "GET", path: "/api/v1/search", summary: "Global search across customers, orders, projects, equipment, suppliers, invoices", tags: ["search"],
  query: z.object({ q: z.string().trim().min(2).max(80) }),
  handler: async ({ db, query, actor }) => {
    const like = `%${query.q}%`;
    const perms = actor!.permissions;
    const can = (p: string) => perms.includes("*") || perms.includes(p) || perms.includes(p.split(".")[0] + ".*");
    const lookups: Promise<Hit[]>[] = [];
    if (can("crm.customers.read")) lookups.push((async () => {
      const { data } = await db.from("customers").select("id,display_name,customer_number,email").or(`display_name.ilike.${like},customer_number.ilike.${like},email.ilike.${like}`).limit(5);
      return (data ?? []).map((c) => ({ type: "Customer", id: c.id, title: c.display_name, subtitle: `${c.customer_number}${c.email ? " · " + c.email : ""}`, href: `/customers/${c.id}` }));
    })());
    if (can("rental.orders.read")) lookups.push((async () => {
      const { data } = await db.from("rental_orders").select("id,order_number,status,customers(display_name)").ilike("order_number", like).limit(5);
      return (data ?? []).map((o) => ({ type: "Order", id: o.id, title: o.order_number, subtitle: `${(o.customers as { display_name: string } | null)?.display_name ?? ""} · ${o.status}`, href: `/rental/orders/${o.id}` }));
    })());
    if (can("rental.quotations.read")) lookups.push((async () => {
      const { data } = await db.from("rental_quotations").select("id,quotation_number,status").ilike("quotation_number", like).limit(3);
      return (data ?? []).map((q) => ({ type: "Quotation", id: q.id, title: q.quotation_number, subtitle: q.status, href: `/rental/quotations/${q.id}` }));
    })());
    if (can("events.projects.read")) lookups.push((async () => {
      const { data } = await db.from("event_projects").select("id,project_number,title,status").or(`title.ilike.${like},project_number.ilike.${like}`).limit(5);
      return (data ?? []).map((p) => ({ type: "Project", id: p.id, title: p.title, subtitle: `${p.project_number} · ${p.status}`, href: `/events/projects/${p.id}` }));
    })());
    if (can("catalog.equipment.read")) lookups.push((async () => {
      const { data } = await db.from("equipment").select("id,name,sku").or(`name.ilike.${like},sku.ilike.${like}`).limit(5);
      return (data ?? []).map((e) => ({ type: "Equipment", id: e.id, title: e.name, subtitle: e.sku, href: `/rental/catalog/${e.id}` }));
    })());
    if (can("procurement.suppliers.read")) lookups.push((async () => {
      const { data } = await db.from("suppliers").select("id,name,supplier_number").ilike("name", like).limit(3);
      return (data ?? []).map((s) => ({ type: "Supplier", id: s.id, title: s.name, subtitle: s.supplier_number, href: `/operations/suppliers/${s.id}` }));
    })());
    if (can("finance.invoices.read")) lookups.push((async () => {
      const { data } = await db.from("invoices").select("id,invoice_number,status,total").ilike("invoice_number", like).limit(3);
      return (data ?? []).map((i) => ({ type: "Invoice", id: i.id, title: i.invoice_number ?? "Draft", subtitle: `${i.status} · ${i.total}`, href: `/finance/invoices/${i.id}` }));
    })());
    const results = await Promise.all(lookups);
    return results.flat().slice(0, 20);
  },
});
