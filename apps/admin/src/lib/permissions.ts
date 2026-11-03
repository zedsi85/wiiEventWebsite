/** Client-safe permission helpers and the Actor shape (no server-only imports). */

export interface ActorRole { id: string; code: string; name: string }

export interface Actor {
  userId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  locale: string;
  timezone: string;
  isActive: boolean;
  roles: ActorRole[];
  permissions: string[];
}

export function hasPermission(actor: Pick<Actor, "permissions"> | null | undefined, code: string): boolean {
  if (!actor) return false;
  const domain = code.split(".")[0];
  return actor.permissions.includes("*") || actor.permissions.includes(code) || actor.permissions.includes(`${domain}.*`);
}

export function hasAnyPermission(actor: Pick<Actor, "permissions"> | null | undefined, codes: string[]): boolean {
  return codes.some((c) => hasPermission(actor, c));
}
