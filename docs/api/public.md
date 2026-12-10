# Public website API — `/api/v1/public/*`

Unauthenticated endpoints called by the static website (`apps/website`, `js/api.js`).
Implementation: `apps/admin/src/server/modules/public/{routes,service,lib,acknowledge}.ts`,
schemas: `packages/validation/src/public.ts` (`publicApi`).

| | |
| --- | --- |
| Auth | none (`auth: "public"`): the handler uses the **service-role** client; the SQL functions are not callable by `anon` |
| CORS | `Origin` must be listed in `PUBLIC_API_ALLOWED_ORIGINS` (otherwise `403 FORBIDDEN`); requests without `Origin` (curl, server-to-server) are allowed. Every route exports `OPTIONS = publicOptions()` for preflight |
| Rate limits (per IP, 10 min window) | catalog & equipment 300 · availability, quote, config 120 · rental-requests & event-briefs **10** → `429 RATE_LIMITED` + `Retry-After` |
| Idempotency | submissions require `idempotencyKey` (uuid) in the body; also send it as `Idempotency-Key` header. Same key → same request (SQL-level) and the stored response is replayed (`idempotent-replayed: true`) |
| Money | decimal strings, TND, 3 decimals (`"1250.500"`). The API never accepts prices: totals come from `price_rental_line` / `submit_rental_request` |
| Never exposed | internal cost, replacement value, stock counts (availability returns `maxQuantity` only when the request cannot be met) |
| Status codes | GET → 200, POST → 201 (also for availability/quote, by the shared route toolkit). Errors use the standard envelope `{ "error": { code, message, details, requestId } }` |

Local base URL: `http://localhost:3000`; production: `https://admin.wiievent.com`.

## GET `/api/v1/public/catalog`

Query: `category` (category slug) · `q` (name / description / SKU) · `featured=true|false` · `page` (1) · `pageSize` (12, max 48).
Active, rentable equipment in active categories; featured first, then by name.

```bash
curl -s 'http://localhost:3000/api/v1/public/catalog?category=lighting&pageSize=2' -H 'Origin: http://localhost:8000'
```

```json
{
  "data": [{
    "id": "00000000-0000-4000-8000-000000000308", "slug": "par-led-rgbw", "name": "Projecteur PAR LED RGBW",
    "shortDescription": "PAR LED 18×10 W", "category": { "id": "…", "name": "Lighting", "slug": "lighting" },
    "trackingType": "BULK", "requiresOperator": false, "unit": "piece", "minRentalDays": 1, "isFeatured": true,
    "pricing": { "currency": "TND", "daily": "25.000", "weekend": "42.000", "weekly": "110.000", "deposit": "80.000" },
    "image": { "url": "https://admin.wiievent.com/api/v1/public/images/<imageId>", "alt": "…" }
  }],
  "categories": [{ "id": "…", "name": "Lighting", "slug": "lighting", "icon": "lightbulb", "count": 3 }],
  "page": 1, "pageSize": 2, "total": 3, "totalPages": 2
}
```

`pricing` is the current active TND row (same rule as `app.current_pricing`), `null` when the item has no price
(show "price on request"). `image` is the primary image (or first by sort order) as a **permanent URL**
(`/api/v1/public/images/{id}`, below); `null` when the item has no photo. `categories[].count`
counts the whole public catalog (not the current filter).

## GET `/api/v1/public/equipment/{slug}`

Summary fields + `description`, `brand`, `model`, `setupMinutes`, `attributes[] {name, value, unit}`, `images[] {url, alt}`.
`404 NOT_FOUND` for unknown, inactive or non-rentable items.

## GET `/api/v1/public/images/{id}`

The bytes of one equipment photo (`image/png`, `image/jpeg` or `image/webp`), streamed from the private
`equipment-images` bucket. The address never changes for a given image, so it is safe to keep in a saved cart.
`Cache-Control: public, max-age=86400, s-maxage=86400`: browsers and the CDN keep it for a day, so a photo that was
deleted, or whose item was taken off the website, can still be served from cache for up to a day.
`404 NOT_FOUND` when the image does not exist or its item is inactive, non-rentable or in an inactive category.
Rate limit: 900 requests / 10 min per IP (only uncached requests count). The session middleware skips this path.

```bash
curl -s http://localhost:3000/api/v1/public/equipment/par-led-rgbw
```

## POST `/api/v1/public/availability`

```bash
curl -s -X POST http://localhost:3000/api/v1/public/availability -H 'Content-Type: application/json' -d '{
  "startsAt": "2027-06-10T09:00:00+01:00", "endsAt": "2027-06-12T18:00:00+01:00",
  "items": [{ "equipmentId": "00000000-0000-4000-8000-000000000301", "quantity": 20 },
            { "equipmentId": "00000000-0000-4000-8000-000000000305", "quantity": 30 }] }'
```

```json
{ "data": { "allAvailable": false, "items": [
  { "equipmentId": "…301", "requested": 20, "available": true },
  { "equipmentId": "…305", "requested": 30, "available": false, "maxQuantity": 16 } ] } }
```

Uses `check_availability_many` on the default warehouse. Body rules (shared with quote and rental requests):
ISO datetimes with offset, `endsAt > startsAt`, period ≤ 120 days and not in the past, 1–40 distinct items,
quantity 1–10 000. Unknown / inactive / non-rentable items → `422 VALIDATION_ERROR` with `details.equipmentIds`.

## POST `/api/v1/public/quote`

Same body + optional `customerType`. Each line priced by `price_rental_line` (grid + price rules); totals rounded like
`submit_rental_request` (line = round(unit × qty, 3), total = round(subtotal × (1 + VAT), 3)); VAT = default `tax_rates` row.

```bash
curl -s -X POST http://localhost:3000/api/v1/public/quote -H 'Content-Type: application/json' -d '{
  "startsAt": "2027-06-10T09:00:00+01:00", "endsAt": "2027-06-12T18:00:00+01:00",
  "items": [{ "equipmentId": "00000000-0000-4000-8000-000000000301", "quantity": 20 },
            { "equipmentId": "00000000-0000-4000-8000-000000000305", "quantity": 10 }] }'
```

```json
{ "data": { "currency": "TND", "days": 3,
  "lines": [{ "equipmentId": "…301", "name": "Chaise banquet blanche", "quantity": 20, "days": 3, "minRentalDays": 1, "meetsMinimum": true,
              "unitPeriodPrice": "12.000", "lineTotal": "240.000", "depositPerUnit": "10.000", "depositTotal": "200.000" }, …],
  "subtotal": "2940.000", "vatRatePercent": "19", "vatAmount": "558.600", "total": "3498.600", "depositTotal": "3200.000" } }
```

## POST `/api/v1/public/rental-requests`

```bash
KEY=$(uuidgen | tr A-Z a-z)
curl -s -X POST http://localhost:3000/api/v1/public/rental-requests -H 'Content-Type: application/json' -H "Idempotency-Key: $KEY" -d '{
  "kind": "BOOKING",
  "contact": { "name": "Leila Ben Ali", "email": "leila@example.tn", "phone": "+216 20 123 456", "company": "Studio L", "customerType": "COMPANY" },
  "startsAt": "2027-06-10T09:00:00+01:00", "endsAt": "2027-06-12T18:00:00+01:00",
  "deliveryRequired": true, "deliveryAddress": { "line1": "Rue du Lac 12", "city": "Tunis", "postalCode": "1053" },
  "venueName": "Les Berges du Lac", "eventType": "Wedding", "notes": "Access from 08:00",
  "items": [{ "equipmentId": "00000000-0000-4000-8000-000000000301", "quantity": 20 }],
  "idempotencyKey": "'$KEY'", "website": "", "consent": true }'
```

```json
{ "data": { "requestNumber": "REQ-2026-00001", "kind": "BOOKING", "status": "NEW",
            "estimatedSubtotal": "240.000", "estimatedTotal": "285.600", "currency": "TND" } }
```

- `kind`: `BOOKING` (default) or `QUOTATION`. `deliveryAddress` is required when `deliveryRequired` is true.
- `website` is a **honeypot** and must be empty/absent; `consent` must be `true` → otherwise `422`.
- The rental period must cover each item's `min_rental_days` → otherwise `422` with the offending items.
- Calls `submit_rental_request` with `source: "WEBSITE"`, client IP, user agent and `metadata {channel, consent, consentAt, origin}`.
  The SQL function matches an existing customer by e-mail, prices each line from the catalog, flags availability and creates a RENTAL CRM lead.
- Acknowledgement: when Inngest is configured (`INNGEST_EVENT_KEY`, or `INNGEST_DEV=1` with the dev server) the route sends
  `rental/request.received` (event id `rental-request-received-<id>` de-duplicates replays) and the job e-mails the customer.
  Otherwise — or if the send fails — the acknowledgement is queued inline through `queueEmail`, so an `email_logs` row
  (`template = rentalRequestAck`, `entity_type = rental_request`) always exists. Without `BREVO_API_KEY` it is recorded as `SKIPPED_NO_PROVIDER`.

## POST `/api/v1/public/event-briefs`

```bash
KEY=$(uuidgen | tr A-Z a-z)
curl -s -X POST http://localhost:3000/api/v1/public/event-briefs -H 'Content-Type: application/json' -H "Idempotency-Key: $KEY" -d '{
  "contact": { "name": "Karim", "email": "karim@example.tn", "phone": "+216 98 765 432", "company": "Karim & Co", "customerType": "COMPANY" },
  "title": "Annual gala 2027", "eventType": "CORPORATE", "eventDate": "2027-09-20", "eventEndDate": "2027-09-20", "startTime": "19:00",
  "durationHours": 5, "city": "Tunis", "locationName": "Palais des Congrès", "venueNeeded": false, "expectedAttendees": 300,
  "objectives": "Celebrate the year", "soundRequirements": "Line array", "ledRequirements": "LED wall 6×3 m",
  "estimatedBudget": "25000", "idempotencyKey": "'$KEY'", "website": "", "consent": true }'
```

```json
{ "data": { "briefNumber": "BRF-2026-00001", "status": "NEW" } }
```

Optional text fields: `objectives`, `creativeDirection`, `technicalRequirements`, `soundRequirements`, `lightingRequirements`,
`ledRequirements`, `stageRequirements`, `furnitureRequirements`, `cateringRequirements`, `entertainmentRequirements`, `notes`.
`eventType` ∈ `CORPORATE, CONCERT, FESTIVAL, WEDDING, CONFERENCE, PRIVATE_PARTY, BRAND_ACTIVATION, PRODUCT_LAUNCH, EXHIBITION, OTHER`.
Calls `submit_event_brief` (source WEBSITE → EVENT_PRODUCTION lead); acknowledgement as above with `event/brief.received` / `eventBriefAck`.

## GET `/api/v1/public/config`

`settings` rows with `is_public = true`, as `{ key: value }` (e.g. `company.identity`, `company.defaults`).

```bash
curl -s http://localhost:3000/api/v1/public/config
```

## Validation error example

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Validation failed",
  "details": [{ "path": "contact.email", "message": "Invalid email address", "code": "invalid_format" }], "requestId": "…" } }
```

The website maps `details[].path` to the form fields (`js/api.js` → `ApiError.fields`).
