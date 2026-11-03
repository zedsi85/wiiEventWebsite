import type { ZodType } from "zod";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type AuthMode = "session" | "public" | "service";

export interface RouteMeta {
  method: HttpMethod;
  /** OpenAPI path, e.g. "/api/v1/customers/{id}" */
  path: string;
  summary: string;
  description?: string;
  tags: string[];
  auth: AuthMode;
  permission?: string | string[];
  query?: ZodType;
  body?: ZodType;
  params?: ZodType;
  response?: ZodType;
  idempotent?: boolean;
  rateLimit?: { limit: number; windowSeconds: number; keyBy?: "ip" | "user" };
  deprecated?: boolean;
}

const routes: RouteMeta[] = [];

export function registerRoute(meta: RouteMeta) {
  const key = `${meta.method} ${meta.path}`;
  const idx = routes.findIndex((r) => `${r.method} ${r.path}` === key);
  if (idx >= 0) routes[idx] = meta; else routes.push(meta);
}

export function allRoutes(): RouteMeta[] {
  return [...routes].sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}
