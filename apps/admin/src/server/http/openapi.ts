import { z, type ZodType } from "zod";
import { allRoutes, type RouteMeta } from "./registry";

type JsonSchema = Record<string, unknown>;

function schemaOf(t: ZodType | undefined): JsonSchema | undefined {
  if (!t) return undefined;
  try {
    const s = z.toJSONSchema(t, { target: "draft-2020-12", unrepresentable: "any" }) as JsonSchema;
    delete s.$schema;
    return s;
  } catch {
    return { type: "object" };
  }
}

function paramsFrom(schema: JsonSchema | undefined, location: "query" | "path") {
  if (!schema || schema.type !== "object") return [];
  const props = (schema.properties ?? {}) as Record<string, JsonSchema>;
  const required = new Set((schema.required as string[] | undefined) ?? []);
  return Object.entries(props).map(([name, s]) => ({ name, in: location, required: location === "path" ? true : required.has(name), schema: s, description: s.description }));
}

/** Build an OpenAPI 3.1 document from every registered route. Schemas come from the same Zod objects that validate requests. */
export function buildOpenApiDocument(baseUrl: string) {
  const routes = allRoutes();
  const paths: Record<string, Record<string, unknown>> = {};
  const tags = new Set<string>();
  for (const r of routes) {
    for (const t of r.tags) tags.add(t);
    const op = operationFrom(r);
    paths[r.path] ??= {};
    paths[r.path]![r.method.toLowerCase()] = op;
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "WiiEvent Platform API",
      version: "1.0.0",
      description:
        "REST API for the Wii Event operations platform. Session routes require a Supabase session cookie or `Authorization: Bearer <access token>`. " +
        "Public routes are rate-limited and restricted to the public website origin. All money values are decimal strings (TND, 3 decimals). All timestamps are ISO-8601 UTC.",
    },
    servers: [{ url: baseUrl }],
    tags: [...tags].sort().map((name) => ({ name })),
    components: {
      securitySchemes: {
        supabaseSession: { type: "apiKey", in: "cookie", name: "sb-access-token", description: "Supabase auth cookies set by the admin app" },
        bearer: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
        internalSecret: { type: "apiKey", in: "header", name: "x-internal-secret" },
      },
      schemas: {
        ApiError: {
          type: "object",
          properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" }, details: {}, requestId: { type: "string" } }, required: ["code", "message"] } },
          required: ["error"],
        },
      },
    },
    paths,
  };
}

function operationFrom(r: RouteMeta) {
  const errorRef = { $ref: "#/components/schemas/ApiError" };
  const responses: Record<string, unknown> = {
    [r.method === "POST" ? "201" : "200"]: {
      description: "Success",
      content: { "application/json": { schema: r.response ? { type: "object", properties: { data: schemaOf(r.response) } } : { type: "object", properties: { data: {} } } } },
    },
    "400": { description: "Bad request", content: { "application/json": { schema: errorRef } } },
    "422": { description: "Validation error", content: { "application/json": { schema: errorRef } } },
  };
  if (r.auth === "session") {
    responses["401"] = { description: "Not authenticated", content: { "application/json": { schema: errorRef } } };
    responses["403"] = { description: "Missing permission", content: { "application/json": { schema: errorRef } } };
  }
  if (r.rateLimit || r.auth === "public") responses["429"] = { description: "Rate limited", content: { "application/json": { schema: errorRef } } };
  responses["409"] = { description: "Conflict / invalid state", content: { "application/json": { schema: errorRef } } };
  const permission = r.permission ? (Array.isArray(r.permission) ? r.permission : [r.permission]) : [];
  return {
    summary: r.summary,
    description: [r.description, permission.length ? `Requires one of: ${permission.map((p) => `\`${p}\``).join(", ")}.` : null, r.idempotent ? "Supports the `Idempotency-Key` header." : null].filter(Boolean).join("\n\n") || undefined,
    tags: r.tags,
    deprecated: r.deprecated || undefined,
    security: r.auth === "session" ? [{ supabaseSession: [] }, { bearer: [] }] : r.auth === "service" ? [{ internalSecret: [] }] : [],
    parameters: [...paramsFrom(schemaOf(r.params), "path"), ...paramsFrom(schemaOf(r.query), "query")],
    requestBody: r.body ? { required: true, content: { "application/json": { schema: schemaOf(r.body) } } } : undefined,
    responses,
    "x-permissions": permission,
  };
}
