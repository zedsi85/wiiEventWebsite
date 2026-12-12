# Wii Event — Website Wireframe

A modern, premium, event-tech homepage wireframe for **Wii Event** — a digital
platform and marketplace for event equipment rental and full event production.
Built from the Claude Design handoff bundle and composed against the **Wii Event
Design System**.

## Running

The page code is React JSX (`js/*.jsx`, `tweaks-panel.jsx`). It is compiled once into a minified
`js/site.<hash>.js` that `index.html` loads; React (production build) and Lucide are self-hosted at
pinned versions in `vendor/`. Visitors download no compiler.

```bash
pnpm build:website           # from the repo root: compile the JSX and point index.html at the new file
pnpm build:website --watch   # rebuild on every save while editing
pnpm check:website           # fails if index.html does not match the current sources
python3 -m http.server 8000  # in apps/website, then open http://localhost:8000/
```

**After editing any `.jsx` file, run `pnpm build:website` and commit the new `js/site.<hash>.js` with
the updated `index.html`.** The source files share one scope (a component declared in one file is used
in the next); declaring the same name in two files fails the build.

## Deploying to Vercel

The built files are committed, so Vercel serves the folder as-is (project `wii-event-website`, root
`apps/website`, no build or install command). Pushing the production branch deploys it.
`vercel.json` enables clean URLs and caches `js/site.*.js` and `vendor/*` for a year (their names
change when their content does).

## What's in it

A single-scroll homepage:

1. **Hero** — cinematic media, headline, CTAs, service cards
2. **Service Choice** — rental, rental with installation, full production
3. **Equipment Marketplace** — live catalog, prices and availability
4. **Event Types** — private, corporate, festivals, brand activations
5. **How It Works** — the customer journey
6. **Featured Setups** — example builds
7. **Why Wii Event** — differentiators
8. **Final CTA** — "Plan Your Event"
9. **Footer** — contact (Montplaisir, Tunis · +216 28 663 001 · Instagram), part of WII GROUP

## Live booking & brief forms

The marketplace and the "Plan Your Event" CTAs talk to the admin platform's public API
(`/api/v1/public/*`, documented in `docs/api/public.md`).

| File | Role |
| --- | --- |
| `js/api.js` | Plain-JS fetch client on `window.WiiApi` (JSON helpers, `crypto.randomUUID()` idempotency keys, friendly error messages, field errors, TND formatting) |
| `js/booking.jsx` | `LiveMarketplace` (section 03 fed by `GET /public/catalog`, falls back to the static `Marketplace` when the API is unreachable), equipment detail modal, booking drawer: dates, quantities, live availability + quote with VAT and deposit, request form posting `BOOKING` or `QUOTATION`, success state with the request number. Cart persisted in `localStorage` (`wiievent.booking.v1`) |
| `js/brief.jsx` | 3-step "Request a proposal" form (event basics → requirements → budget & contact) posting to `/public/event-briefs`. Opened by every `[data-open-brief]` element: nav / hero / final "Plan Your Event", "Send us your brief" and "Request this quote" in the Wii Agent section |
| `css/booking.css` | `.wb-*` styles on the design-system tokens |

API base URL: `<meta name="wii-api-base" content="https://admin.wiievent.com">` in `index.html`. When the page is
served from `localhost`/`127.0.0.1` the client uses `http://localhost:3000` (or `?api=http://host:port`). The admin
deployment must list the website origin in `PUBLIC_API_ALLOWED_ORIGINS` (e.g. `https://wiievent.com,https://www.wiievent.com`).

Forms include a hidden honeypot field (`website`) and an explicit consent checkbox; the API rejects submissions
without them. Prices shown are previews — the request is priced again server-side.

Local run with the whole stack: `docs/deployment/LOCAL_STACK.md`.

## Structure

```
index.html                         # entry point (served at / on Vercel)
vercel.json                        # static deploy config (clean URLs, .jsx mime)
css/wireframe.css                  # wireframe layout + animated background system
css/booking.css                    # booking drawer, modals, forms
js/                                # React (Babel) section components
js/api.js, js/booking.jsx, js/brief.jsx  # live booking + brief forms (public API)
tweaks-panel.jsx                   # the Tweaks shell
assets/                            # event photography + logos
_ds/.../                           # bound Wii Event Design System (tokens, styles, bundle)
```

The design system is loaded via `_ds/<folder>/_ds_bundle.js`; its components are
available on `window.WiiEventDesignSystem_37bcec` (Button, Badge, SearchBar,
CategoryCard, EquipmentCard, SupplierCard, ServiceOptionSelector, …).
