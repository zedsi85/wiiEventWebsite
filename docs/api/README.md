# API (`/api/v1`)

The REST API is served by the admin app (Next.js route handlers) and documented
live at `GET /api/v1/openapi.json` (OpenAPI 3.1, generated from the Zod schemas
that validate every request). Open it in Swagger UI / Redoc or import it into
Postman.

## Conventions

| Topic | Rule |
| --- | --- |
| Base URL | `https://admin.wiievent.com/api/v1` (local: `http://localhost:3000/api/v1`) |
| Auth (staff) | Supabase session cookie (set by the admin login) or `Authorization: Bearer <supabase access token>` |
| Auth (website) | none; `/api/v1/public/*` only, CORS-restricted to `PUBLIC_API_ALLOWED_ORIGINS`, rate-limited per IP |
| Auth (internal jobs) | `x-internal-secret: <APP_SIGNING_SECRET>` on `auth: "service"` routes |
| Permissions | every route declares the permission(s) it needs (`x-permissions` in OpenAPI); the database enforces the same codes through RLS |
| Envelope | single: `{ "data": … }` · list: `{ "data": [...], "page", "pageSize", "total", "totalPages" }` · error: `{ "error": { "code", "message", "details", "requestId" } }` |
| Pagination | `?page=1&pageSize=25&sort=<column>&order=asc|desc&q=<search>` — `sort` must be in the route's allow-list |
| Money | decimal **strings** (`"1250.500"`), 3 decimals for TND, never floats |
| Dates | ISO-8601 UTC (`2027-06-10T08:00:00Z`); `date` fields as `YYYY-MM-DD` |
| Idempotency | send `Idempotency-Key: <uuid>` on `POST` routes marked idempotent; a replay returns the stored response with `idempotent-replayed: true` |
| Rate limiting | `x-ratelimit-remaining` header; `429` + `Retry-After` when exhausted |
| Request id | `x-request-id` is echoed (or generated) on every response and stored in audit rows |

## Error codes

| HTTP | code | meaning |
| --- | --- | --- |
| 422 | `VALIDATION_ERROR` | body/query/params failed Zod validation; `details[]` lists `path` + `message` |
| 401 | `UNAUTHENTICATED` | no/expired session |
| 403 | `FORBIDDEN` | missing permission (`details.required`) or RLS denial |
| 404 | `NOT_FOUND` | |
| 409 | `CONFLICT`, `INVALID_STATE_TRANSITION`, `INSUFFICIENT_STOCK`, `ASSET_UNAVAILABLE`, `STAFF_DOUBLE_BOOKED`, `DOCUMENT_IMMUTABLE`, `IDEMPOTENCY_CONFLICT` | business rule violations raised by the database functions (SQLSTATE `WE001`–`WE007`) |
| 429 | `RATE_LIMITED` | |
| 503 | `INTEGRATION_UNAVAILABLE` | e.g. service role key or e-mail provider not configured |
| 500 | `INTERNAL_ERROR` | logged with the request id (and Sentry when configured) |

## Domains

`users` `roles` `permissions` `activity` `audit` `settings` `notifications` `search` ·
`customers` `leads` · `catalog` `equipment` `warehouses` `inventory` `availability` ·
`rentals` `rental-quotations` `rental-orders` · `events` `event-proposals` `event-budgets`
`production` `tasks` · `suppliers` `procurement` · `workforce` · `logistics` ·
`finance` `invoices` `payments` · `documents` · `analytics` · `public`.

Each domain lives in `apps/admin/src/server/modules/<domain>/routes.ts`; see
`docs/architecture/MODULE_CONVENTIONS.md` for how routes are built.

## Examples

```bash
# list customers (session cookie)
curl -b cookies.txt "https://admin.wiievent.com/api/v1/customers?q=atlas&pageSize=10"

# create a lead idempotently
curl -b cookies.txt -X POST https://admin.wiievent.com/api/v1/leads \
  -H "Content-Type: application/json" -H "Idempotency-Key: 6c4d…" \
  -d '{"division":"EVENT_PRODUCTION","title":"Gala 2027","source":"PHONE","estimatedValue":"25000"}'

# public website: check availability (no auth, CORS from wiievent.com)
curl -X POST https://admin.wiievent.com/api/v1/public/availability \
  -H "Content-Type: application/json" \
  -d '{"items":[{"equipmentId":"…","quantity":20}],"startsAt":"2027-06-10T08:00:00Z","endsAt":"2027-06-12T18:00:00Z"}'
```
