# WiiEvent — Initial Repository Audit

Date: 2026-11-03
Repository: https://github.com/zedsi85/wiiEventWebsite.git
Branch audited: `claude/tender-maxwell-anc3mf` (the only branch on the remote; there is no `main`)
Commits at audit time: 2 (`a460518` wireframe, `06d72e6` Vercel deployability)

## 1. Summary

The repository contained **only the public marketing website**, implemented as a
zero-build static page. There was no application framework, no package manifest,
no backend, no database, no authentication, no environment configuration and no
tests. Everything in sections 6–16 of the implementation brief had to be created
from scratch. The website itself is preserved unchanged and relocated to
`apps/website/` (see §9).

## 2. Frontend framework

| Question | Finding |
| --- | --- |
| Framework | **None.** Plain `index.html` that loads React 18.3.1 UMD + `@babel/standalone` 7.29.0 from unpkg and compiles `.jsx` files in the browser. |
| Next.js | Not present. No `package.json`, no `node_modules`, no bundler. |
| TypeScript | Not present. |
| Styling | Hand-written CSS (`css/wireframe.css`, 387 lines) on top of the Wii Event Design System token CSS. No Tailwind. |
| Icons | Lucide, loaded from `https://unpkg.com/lucide@latest` (unpinned). |
| Fonts | Google Fonts: Archivo (display), Manrope (body), Space Mono (eyebrow/mono). Loaded through `_ds/.../tokens/fonts.css`. |

The brief asked to "follow the existing repository's framework and version". Since
there is none, Next.js was introduced for the admin platform only (§9), and the
website keeps its zero-build setup.

## 3. Website structure

Single-scroll homepage, hash-anchored sections, mounted by `js/app.jsx` into `#root`:

| Order | Component | File |
| --- | --- | --- |
| — | `Nav` | `js/sections-a.jsx` |
| 01 | `Hero` | `js/sections-a.jsx` |
| 02 | `ServiceChoice` | `js/sections-a.jsx` |
| 03 | `Marketplace` (search, 8 category tiles, 4 featured listings) | `js/sections-b.jsx` |
| 04 | `EventTypes` | `js/sections-b.jsx` |
| 05 | `Preview3D` | `js/sections-c.jsx` |
| 06 | `WiiAgent` (scripted chat demo) | `js/agent.jsx` |
| 07 | `HowItWorks` | `js/sections-c.jsx` |
| 08 | `FeaturedSetups` | `js/sections-d.jsx` |
| 09 | `SupplierCTA` | `js/sections-d.jsx` |
| 10 | `Trust` | `js/sections-d.jsx` |
| 11 | `FinalCTA`, `Footer` | `js/sections-d.jsx` |
| — | `TweaksPanel` (design tweak shell: accent, motion, markers, headline) | `tweaks-panel.jsx` |
| — | Shared helpers `Icon`, `useLucide`, `Reveal`, `ArtBg`, `Spotlight`, `Diamonds`, `SectionIndex` | `js/dynamic.jsx` |

All content is static sample data (e.g. prices in USD `$240 / day`, fictional
suppliers). No forms submit anywhere; CTAs are anchor links. Nothing on the site
talks to a server.

## 4. Design system

Bound design system at `_ds/wii-event-design-system-37bcec06-b2fa-4634-97aa-8ee7c2fb0058/`:

- `styles.css` imports the token files: `tokens/fonts.css`, `colors.css`, `spacing.css`, `radius.css`, `motion.css`, `typography.css`.
- `_ds_bundle.js` (92 KB, plain JS, pre-compiled) exposes `window.WiiEventDesignSystem_37bcec` with components: `Badge`, `Button`, `Input`, `SearchBar`, `CategoryCard`, `EquipmentCard`, `RentalDurationSelector`, `ServiceCard`, `ServiceOptionSelector`, `SupplierCard`.
- `_ds_manifest.json` lists tokens, components, themes (`.wii-dark`) and guideline cards. The guideline card HTML files referenced by the manifest are **not** in the repo (only the manifest, bundle, tokens, readme).
- `readme.md` documents voice, visual foundations, iconography.

Token highlights reused by the admin app (see `packages/ui`):

- Ink ramp `--ink-900 #0B0B0D` … `--ink-400 #34343E`; warm ivory neutrals `--neutral-100 #F4F1EA`, `--neutral-050 #FAF8F3`, hairline `--neutral-200 #E2DFD8`.
- Accents: Voltage `#5466FF` (primary action), Pulse `#FF2E9A`, Champagne `#D9B26A`.
- Status: success `#2FB67A`, warning `#E8A33D`, danger `#E5484D`.
- Radii 6/10/14/20/28/36/pill, layered soft shadows, voltage focus ring.
- Type roles: Archivo 800–900 uppercase display, Manrope body, Space Mono eyebrows.

The bundle is a browser global and cannot be imported by a Next.js/TypeScript
app, so the admin UI re-implements the needed primitives in React/TypeScript
against the **same tokens** (`packages/ui`). The website keeps using the bundle.

## 5. Dependencies

No `package.json`. Runtime dependencies are CDN script tags in `index.html`:

| Package | Version | Pinned | Note |
| --- | --- | --- | --- |
| react | 18.3.1 | yes (SRI hash) | **development build** served in production |
| react-dom | 18.3.1 | yes (SRI hash) | development build |
| @babel/standalone | 7.29.0 | yes (SRI hash) | in-browser JSX compile on every page load |
| lucide | `latest` | **no** | unpinned, no SRI |

Local tooling found on the development machine: Node 20.13.1, npm 10.7, yarn 1.22,
Docker 24 (running), git 2.54, gh 2.97. Missing: pnpm (installed during Phase 0),
Supabase CLI (used via `npx supabase@3`), Vercel CLI, psql.

## 6. Routing

Single route `/`. In-page navigation uses hash anchors (`#marketplace`, `#services`,
`#agent`, …). `vercel.json` sets `cleanUrls: true` and `trailingSlash: false`.
There are no other pages, no rewrites, no redirects.

## 7. Existing APIs

None. No route handlers, no serverless functions, no fetch calls to any backend.

## 8. Environment variables, auth, database, deployment

| Area | Finding |
| --- | --- |
| Environment variables | None. No `.env*` files, no references to `process.env`. |
| Authentication | None. |
| Database | None in the repository. A local Docker Postgres (`wii-pg-local`, port 54329) was found on the machine but belongs to an unrelated ticketing project (tables like `tickets`, `cashless_wallets`). It is not used by this repository and was left untouched. |
| Deployment | Vercel static deploy, framework preset "Other", no build/install command. `vercel.json` adds the `text/babel` content type for `.jsx` so the in-browser Babel transform picks them up. |
| `.gitignore` | Missing. |
| CI | None. |
| Tests | None. |

## 9. Decisions taken as a result of the audit

1. **Monorepo with pnpm workspaces.** The static website moves verbatim to
   `apps/website/` (including its own `vercel.json` and README). The Vercel project
   for `wiievent.com` must have **Root Directory = `apps/website`** after this change;
   nothing else about it changes. The admin platform lives in `apps/admin/` and is
   deployed as a second Vercel project (`admin.wiievent.com`, Root Directory = `apps/admin`).
2. **Next.js 15 (App Router) + TypeScript** for the admin platform and the `/api/v1`
   backend. There was no existing framework version to follow.
3. **Design continuity.** `packages/ui` carries the design-system tokens as CSS
   variables and a Tailwind v4 theme mapping so the admin app is on-brand without
   depending on the browser-global bundle.
4. **Public website integration (Phase 7)** is done by adding a small, dependency-free
   API client and booking/brief components to the static site that call the admin
   app's public `/api/v1/public/*` endpoints with CORS restricted to `wiievent.com`.
   The site is not rebuilt.
5. **Website hardening follow-ups** (not in scope of the backend brief, recorded here):
   switch React/ReactDOM to production builds, pin `lucide`, vendor the CDN assets,
   replace USD sample prices with catalog-driven TND prices once Phase 7 lands.

See `docs/ARCHITECTURE.md` for the resulting architecture and `DEVELOPMENT_STATUS.md`
for progress.
