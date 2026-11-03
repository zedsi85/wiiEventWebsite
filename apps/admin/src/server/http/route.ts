import "server-only";
import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { nanoid } from "nanoid";
import type { ZodType, z } from "zod";
import type { TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { supabaseService } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/env";
import { getSession, hasAnyPermission, type Actor } from "@/server/auth/session";
import { toErrorResponse } from "./errors";
import { registerRoute, type AuthMode, type HttpMethod, type RouteMeta } from "./registry";
import { corsHeaders, isOriginAllowed } from "./cors";
import { hitRateLimit } from "./rate-limit";
import { recordActivity } from "./audit";

export interface RouteContext<Q = unknown, B = unknown, P = unknown> {
  req: NextRequest;
  requestId: string;
  ip: string;
  /** Session client (RLS) for session routes; service client for public/service routes. */
  db: TypedSupabaseClient;
  actor: Actor | null;
  query: Q;
  body: B;
  params: P;
  /** Record a user activity entry (fire-and-forget, never throws). */
  audit: (action: string, entity?: { type: string; id: string }, metadata?: Record<string, unknown>) => Promise<void>;
}

export interface RouteDefinition<Q extends ZodType | undefined, B extends ZodType | undefined, P extends ZodType | undefined> {
  method: HttpMethod;
  path: string;
  summary: string;
  description?: string;
  tags: string[];
  auth?: AuthMode;
  permission?: string | string[];
  query?: Q;
  body?: B;
  params?: P;
  response?: ZodType;
  idempotent?: boolean;
  rateLimit?: { limit: number; windowSeconds: number; keyBy?: "ip" | "user" };
  /** Optional automatic activity log after a successful mutation. */
  audit?: { action: string; entityType?: string };
  handler: (
    ctx: RouteContext<Q extends ZodType ? z.output<Q> : undefined, B extends ZodType ? z.output<B> : undefined, P extends ZodType ? z.output<P> : Record<string, string>>,
  ) => Promise<unknown>;
}

export type NextRouteHandler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

const JSON_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Builds a Next.js route handler with the full request lifecycle:
 * CORS (public) → rate limit → auth → authorization → validation → idempotency → handler → envelope → audit.
 */
export function defineRoute<Q extends ZodType | undefined = undefined, B extends ZodType | undefined = undefined, P extends ZodType | undefined = undefined>(
  def: RouteDefinition<Q, B, P>,
): NextRouteHandler & { meta: RouteMeta } {
  const auth: AuthMode = def.auth ?? "session";
  const meta: RouteMeta = {
    method: def.method, path: def.path, summary: def.summary, description: def.description, tags: def.tags, auth, permission: def.permission,
    query: def.query, body: def.body, params: def.params, response: def.response, idempotent: def.idempotent, rateLimit: def.rateLimit,
  };
  registerRoute(meta);

  const handler: NextRouteHandler = async (req, routeCtx) => {
    const requestId = req.headers.get("x-request-id") ?? nanoid(12);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip") ?? "0.0.0.0";
    const origin = req.headers.get("origin");
    const extraHeaders: Record<string, string> = { "x-request-id": requestId };

    try {
      if (auth === "public") {
        if (origin && !isOriginAllowed(origin)) throw errors.forbidden("Origin not allowed");
        Object.assign(extraHeaders, corsHeaders(origin));
      }

      // Authentication / authorization
      let actor: Actor | null = null;
      let db: TypedSupabaseClient;
      if (auth === "session") {
        const session = await getSession();
        if (!session) throw errors.unauthenticated();
        actor = session.actor;
        db = session.db;
        const required = def.permission ? (Array.isArray(def.permission) ? def.permission : [def.permission]) : [];
        if (required.length && !hasAnyPermission(actor, required)) throw errors.forbidden(undefined, { required });
      } else {
        if (!hasServiceRole()) throw errors.integrationUnavailable("Supabase service role");
        db = supabaseService();
        if (auth === "service") {
          // Internal callers (jobs) must present the signing secret.
          const secret = process.env.APP_SIGNING_SECRET;
          const presented = req.headers.get("x-internal-secret");
          if (!secret || presented !== secret) throw errors.unauthenticated("Internal secret required");
        }
      }

      // Rate limiting (public routes default to 60 req / 10 min per IP)
      const rl = def.rateLimit ?? (auth === "public" ? { limit: 60, windowSeconds: 600, keyBy: "ip" as const } : undefined);
      if (rl) {
        const key = rl.keyBy === "user" && actor ? `user:${actor.userId}` : `ip:${ip}`;
        const remaining = await hitRateLimit(`${def.method}:${def.path}:${key}`, rl.limit, rl.windowSeconds);
        extraHeaders["x-ratelimit-remaining"] = String(Math.max(0, remaining));
        if (remaining < 0) throw errors.rateLimited(rl.windowSeconds);
      }

      // Validation
      const rawParams = await routeCtx.params;
      const params = def.params ? def.params.parse(rawParams) : rawParams;
      const url = new URL(req.url);
      const rawQuery: Record<string, string | string[]> = {};
      for (const [k, v] of url.searchParams.entries()) {
        const existing = rawQuery[k];
        rawQuery[k] = existing === undefined ? v : Array.isArray(existing) ? [...existing, v] : [existing, v];
      }
      const query = def.query ? def.query.parse(rawQuery) : undefined;
      let rawBody: unknown = undefined;
      if (JSON_METHODS.has(def.method) && def.body) {
        const text = await req.text();
        try { rawBody = text ? JSON.parse(text) : {}; } catch { throw errors.validation("Body must be valid JSON"); }
      }
      const body = def.body ? def.body.parse(rawBody ?? {}) : undefined;

      // Idempotency (POST with Idempotency-Key header)
      const idemKey = def.idempotent && def.method === "POST" ? req.headers.get("idempotency-key") : null;
      const idemScope = `${def.method} ${def.path}:${actor?.userId ?? ip}`;
      const bodyHash = idemKey ? createHash("sha256").update(JSON.stringify(body ?? null)).digest("hex") : null;
      if (idemKey && bodyHash && hasServiceRole()) {
        const svc = supabaseService();
        const { data: existing } = await svc.from("idempotency_keys").select("request_hash,response_status,response_body").eq("scope", idemScope).eq("key", idemKey).maybeSingle();
        if (existing) {
          if (existing.request_hash !== bodyHash) throw errors.idempotencyConflict();
          if (existing.response_status != null) {
            return NextResponse.json(existing.response_body, { status: existing.response_status, headers: { ...extraHeaders, "idempotent-replayed": "true" } });
          }
        } else {
          await svc.from("idempotency_keys").insert({ scope: idemScope, key: idemKey, request_hash: bodyHash });
        }
      }

      const audit: RouteContext["audit"] = async (action, entity, metadata) => {
        await recordActivity(db, actor, { action, entityType: entity?.type, entityId: entity?.id, metadata, ip, userAgent: req.headers.get("user-agent"), requestId });
      };

      const result = await def.handler({ req, requestId, ip, db, actor, query, body, params, audit } as never);

      const status = def.method === "POST" ? 201 : 200;
      const payload = result instanceof Response ? null : wrap(result);
      if (def.audit && actor && JSON_METHODS.has(def.method)) {
        const entityId = extractId(result, params as Record<string, string>);
        void audit(def.audit.action, def.audit.entityType && entityId ? { type: def.audit.entityType, id: entityId } : undefined);
      }
      if (result instanceof Response) {
        for (const [k, v] of Object.entries(extraHeaders)) result.headers.set(k, v);
        return result;
      }
      if (idemKey && bodyHash && hasServiceRole()) {
        await supabaseService().from("idempotency_keys").update({ response_status: status, response_body: payload as never }).eq("scope", idemScope).eq("key", idemKey);
      }
      return NextResponse.json(payload, { status, headers: extraHeaders });
    } catch (e) {
      const res = toErrorResponse(e, requestId);
      for (const [k, v] of Object.entries(extraHeaders)) res.headers.set(k, v);
      return res;
    }
  };

  return Object.assign(handler, { meta });
}

function wrap(result: unknown) {
  if (result && typeof result === "object" && "data" in (result as object) && "total" in (result as object)) return result; // paginated
  if (result === undefined || result === null) return { data: null };
  return { data: result };
}

function extractId(result: unknown, params: Record<string, string>): string | undefined {
  if (params?.id) return params.id;
  if (result && typeof result === "object") {
    const r = result as { id?: string; data?: { id?: string } };
    return r.id ?? r.data?.id;
  }
  return undefined;
}

/** CORS preflight for public endpoints. */
export function publicOptions(): NextRouteHandler {
  return async (req) => {
    const origin = req.headers.get("origin");
    if (origin && !isOriginAllowed(origin)) return new NextResponse(null, { status: 403 });
    return new NextResponse(null, { status: 204, headers: corsHeaders(origin) });
  };
}
