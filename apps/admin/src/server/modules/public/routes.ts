/**
 * Public website API — unauthenticated (`auth: "public"` → service-role client), CORS restricted to
 * PUBLIC_API_ALLOWED_ORIGINS, rate-limited per IP. Never exposes costs, replacement values or stock counts.
 */
import { publicApi } from "@wiievent/validation";
import { defineRoute } from "@/server/http/route";
import * as svc from "./service";

const tags = ["public"];
const browse = { limit: 300, windowSeconds: 600, keyBy: "ip" as const };
/** Photos are cached by the CDN and by browsers, so only a first view of each one reaches this limit. */
const images = { limit: 900, windowSeconds: 600, keyBy: "ip" as const };
const interactive = { limit: 120, windowSeconds: 600, keyBy: "ip" as const };
const submission = { limit: 10, windowSeconds: 600, keyBy: "ip" as const };

const meta = (req: Request, ip: string): svc.RequestMeta => ({ ip, userAgent: req.headers.get("user-agent"), origin: req.headers.get("origin") });

export const publicCatalog = defineRoute({
  method: "GET", path: "/api/v1/public/catalog", auth: "public", tags, rateLimit: browse,
  summary: "Website catalog: active rentable equipment with TND pricing, primary image and category counts",
  description: "Returns `{ data, categories, page, pageSize, total, totalPages }`. Image URLs are permanent (`/api/v1/public/images/{id}`).",
  query: publicApi.catalogQuery,
  handler: ({ db, query }) => svc.listCatalog(db, query),
});

export const publicEquipment = defineRoute({
  method: "GET", path: "/api/v1/public/equipment/{slug}", auth: "public", tags, rateLimit: browse,
  summary: "Public equipment detail (attributes, images, pricing, minimum rental days)",
  params: publicApi.slugParam, response: publicApi.publicEquipmentDetail,
  handler: ({ db, params }) => svc.getEquipmentBySlug(db, params.slug),
});

export const publicImage = defineRoute({
  method: "GET", path: "/api/v1/public/images/{id}", auth: "public", tags, rateLimit: images,
  summary: "Equipment photo (binary PNG, JPEG or WebP)",
  description: "Permanent address of one photo, cacheable for a day. Serves only photos of active, rentable equipment; anything else is 404.",
  params: publicApi.imageParam,
  handler: ({ db, params }) => svc.getPublicImage(db, params.id),
});

export const publicAvailability = defineRoute({
  method: "POST", path: "/api/v1/public/availability", auth: "public", tags, rateLimit: interactive,
  summary: "Check availability of a cart for a period (maxQuantity only when the request cannot be met)",
  body: publicApi.availabilityRequest, response: publicApi.availabilityResponse,
  handler: ({ db, body }) => svc.checkAvailability(db, body),
});

export const publicQuote = defineRoute({
  method: "POST", path: "/api/v1/public/quote", auth: "public", tags, rateLimit: interactive,
  summary: "Priced preview of a cart (catalog pricing rules, default VAT, deposit)",
  body: publicApi.quoteRequest, response: publicApi.quoteResponse,
  handler: ({ db, body }) => svc.quote(db, body),
});

export const publicRentalRequest = defineRoute({
  method: "POST", path: "/api/v1/public/rental-requests", auth: "public", tags, rateLimit: submission, idempotent: true,
  summary: "Submit a website booking or quotation request (creates the request and a CRM lead, sends an acknowledgement)",
  body: publicApi.rentalRequest, response: publicApi.rentalRequestResponse,
  handler: ({ db, body, req, ip }) => svc.submitRentalRequest(db, body, meta(req, ip)),
});

export const publicEventBrief = defineRoute({
  method: "POST", path: "/api/v1/public/event-briefs", auth: "public", tags, rateLimit: submission, idempotent: true,
  summary: "Submit an event production brief (creates the brief and a CRM lead, sends an acknowledgement)",
  body: publicApi.eventBrief, response: publicApi.eventBriefResponse,
  handler: ({ db, body, req, ip }) => svc.submitEventBrief(db, body, meta(req, ip)),
});

export const publicConfig = defineRoute({
  method: "GET", path: "/api/v1/public/config", auth: "public", tags, rateLimit: interactive,
  summary: "Public settings (company identity, operating defaults)",
  handler: ({ db }) => svc.publicConfig(db),
});
