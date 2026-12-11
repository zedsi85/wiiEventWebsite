import { z } from "zod";
import { email, nonEmpty, pageQuery, shortText, uuid } from "./common";

export const login = z.object({ email, password: z.string().min(8).max(128) });

export const profile = z.object({
  id: uuid,
  email: z.string(),
  fullName: z.string(),
  phone: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  jobTitle: z.string().nullable(),
  isActive: z.boolean(),
  roles: z.array(z.object({ id: uuid, code: z.string(), name: z.string() })),
  permissions: z.array(z.string()),
  createdAt: z.string(),
});
export type Profile = z.infer<typeof profile>;

export const listUsersQuery = pageQuery.extend({
  role: z.string().optional(),
  active: z.enum(["true", "false"]).optional(),
});

export const createUser = z.object({
  email,
  fullName: nonEmpty.max(120),
  phone: z.string().trim().max(32).optional(),
  jobTitle: shortText.optional(),
  roleIds: z.array(uuid).min(1),
  /** When omitted an invitation email is sent instead of a password being set. */
  password: z.string().min(10).max(128).optional(),
});

export const updateUser = z.object({
  fullName: nonEmpty.max(120).optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  jobTitle: shortText.nullable().optional(),
  isActive: z.boolean().optional(),
  roleIds: z.array(uuid).optional(),
});

/** A user changing their own password. `currentPassword` is required unless the account never had one (joined by invitation link). */
export const changePassword = z.object({
  currentPassword: z.string().max(128).optional(),
  newPassword: z.string().min(10, "Use at least 10 characters").max(128),
});

export const updateMe = z.object({
  fullName: nonEmpty.max(120).optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  jobTitle: shortText.nullable().optional(),
});

export const role = z.object({
  id: uuid,
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isSystem: z.boolean(),
  permissions: z.array(z.string()),
});

export const createRole = z.object({
  code: z.string().trim().min(2).max(60).regex(/^[a-z0-9_]+$/),
  name: nonEmpty.max(80),
  description: z.string().trim().max(500).optional(),
  permissionCodes: z.array(z.string()).default([]),
});

export const updateRole = z.object({
  name: nonEmpty.max(80).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  permissionCodes: z.array(z.string()).optional(),
});

export const activityLogQuery = pageQuery.extend({
  userId: uuid.optional(),
  action: z.string().optional(),
  entityType: z.string().optional(),
  entityId: uuid.optional(),
});
