# Module: public API + website integration

The static website (`apps/website`) now browses the live catalog and submits booking / quotation requests and event
briefs to the admin platform through unauthenticated, rate-limited, CORS-restricted endpoints.

## Backend (`public` module)

| File | Content |
| --- | --- |
| `packages/validation/src/public.ts` (`publicApi`) | catalog query, availability / quote / rental-request / event-brief bodies (honeypot `website` must be empty, `consent: true`, uuid `idempotencyKey`, period rules, unique items) + response shapes |
| `apps/admin/src/server/modules/public/routes.ts` | 7 `defineRoute` (`auth: "public"`, per-route rate limits, idempotent submissions) |
| `…/public/service.ts` | queries (service-role client), RPC calls, mapping that hides costs / replacement values / stock |
| `…/public/lib.ts` | pure helpers: signed-URL cache (1 h URLs, 30 min memory TTL), current-price picking, availability masking, quote totals, search sanitising |
| `…/public/acknowledge.ts` | Inngest `rental/request.received` / `event/brief.received` (event ids de-duplicate) or inline `queueEmail` acknowledgement |
| `apps/admin/src/app/api/v1/public/**/route.ts` | re-exports + `OPTIONS = publicOptions()` |

Routes (details and curl examples: `docs/api/public.md`):

| Method | Path | SQL used |
| --- | --- | --- |
| GET | `/api/v1/public/catalog?category&q&featured&page&pageSize` | `equipment` + categories / pricing / images (permanent photo URLs) |
| GET | `/api/v1/public/equipment/{slug}` | same + attributes |
| GET | `/api/v1/public/images/{id}` | `equipment_images` + item visibility, then the file from the private bucket |
| POST | `/api/v1/public/availability` | `check_availability_many` |
| POST | `/api/v1/public/quote` | `price_rental_line` per line + default `tax_rates` |
| POST | `/api/v1/public/rental-requests` | `submit_rental_request` (source WEBSITE, ip, user agent, consent metadata) |
| POST | `/api/v1/public/event-briefs` | `submit_event_brief` (source WEBSITE) |
| GET | `/api/v1/public/config` | `settings where is_public` |

Rules enforced server-side: items must be active + rentable in an active category; rental period ≤ 120 days, in the
future, ≥ each item's `min_rental_days` (request only — the quote flags `meetsMinimum`); client prices are ignored.

## Website (`apps/website`)

`js/api.js` (client), `js/booking.jsx` (LiveMarketplace with static fallback, equipment modal, booking drawer + form,
cart in localStorage), `js/brief.jsx` (3-step brief), `css/booking.css`; `index.html` loads them after the section
scripts and before `app.jsx` (which mounts the page), plus the `wii-api-base` meta. "Plan Your Event" CTAs (nav, hero,
final CTA), a new "Send us your brief" button and the demo's "Request this quote" open the brief. See `apps/website/README.md`.

## Tests

- `apps/admin/tests/unit/public.test.ts` — 21 tests: schemas (honeypot, consent, idempotency key, periods, delivery
  address, duplicates, stripped client prices, briefs), signed-URL cache (batching, 30 min TTL, per bucket, failures),
  pricing pick, availability masking, quote rounding (2940.000 / 558.600 / 3498.600 / deposit 3200.000).
- `apps/admin/tests/db/public.test.ts` — 10 tests on `wiievent_public`: catalog pricing via `price_rental_line`,
  availability shortfall, public settings, WEBSITE booking (items, lead, totals, ip, metadata), idempotent replay,
  QUOTATION kind, brief + EVENT_PRODUCTION lead + replay, anonymous sessions denied (`42501`).
- `apps/admin/tests/e2e/*.spec.ts` + `apps/admin/playwright.config.ts` — admin customers flow, website booking flow
  (asserted through `GET /api/v1/rentals/requests` and SQL incl. the acknowledgement e-mail log), website brief flow.
  How to run: `docs/deployment/LOCAL_STACK.md`.

## Gaps / follow-ups

- `supabase/config.toml` `[auth.email] enable_signup = false` disables e-mail login with Supabase CLI v3 (see LOCAL_STACK.md);
  needs `[auth.email] enabled = true` by the config owner.
- supabase-js 2.118 requires Node 22 (or `--experimental-websocket` on Node 20) — pin Node 22 on Vercel.
- POST availability / quote answer `201` (shared toolkit maps every POST to 201).
- No CAPTCHA (honeypot + 10 submissions / 10 min / IP only). Rate-limit keys use `x-forwarded-for`.
- Catalog cards always show the DS "Available" badge (date-specific availability is shown in the cart); seed equipment
  has no photos, so cards fall back to category artwork.
- No reference-file upload in the brief form (`referenceFiles` stays `[]`).
- Website still loads React development builds and unpinned `lucide@latest` (pre-existing, see INITIAL_AUDIT §9).
