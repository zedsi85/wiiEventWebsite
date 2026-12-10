# Catalog & Inventory module

Modules `catalog` and `inventory` (admin app). Equipment catalog, price grids and rules,
images, warehouses, stock ledger, serialized assets, transfers, maintenance and availability.
All quantities come from the database (`inventory_movements` → `inventory_balances` trigger,
`app.peak_committed` for availability); all prices come from `price_rental_line`.

## Code

| Layer | Files |
|---|---|
| Validation | `packages/validation/src/catalog.ts`, `inventory.ts` |
| Services | `apps/admin/src/server/modules/catalog/service.ts`, `inventory/service.ts` |
| Routes | `apps/admin/src/server/modules/catalog/routes.ts`, `inventory/routes.ts` (+ re-exports under `src/app/api/v1/**`) |
| Pure helpers (server + client) | `apps/admin/src/components/catalog/utils.ts` — `slugify` (mirrors `app.slugify`), `suggestSku`, `parseTstzRange`/`toTstzRange`, `pickCurrentPrice` (mirrors `app.current_pricing`, display only), `movementEffect`, `toCsv` |
| Shared UI | `components/catalog/equipment-picker.tsx`, `components/inventory/{stock-dialogs,maintenance,maintenance-table,transfers,movements-list,asset-select,feedback}.tsx` |
| Migration | `supabase/migrations/20261103000016_catalog_inventory.sql` |
| Tests | `apps/admin/tests/db/catalog-inventory.test.ts` (17), `apps/admin/tests/unit/catalog-inventory.test.ts` (15) |

## Screens

| Path | Permission | Content |
|---|---|---|
| `/rental/catalog` | catalog.equipment.read | DataTable (search name/SKU; filters category, tracking, active, featured; sort name/SKU/tracking). Thumbnail (10-min signed URL), category, tracking, current daily price, owned/on hand, status. "New equipment" dialog: SKU suggested from the name (made unique server-side), slug auto, category, tracking, unit, replacement value, internal daily cost, description, photos (uploaded once the item exists; the first is the primary image), optional initial grid (needs catalog.pricing.write). |
| `/rental/catalog/[id]` | catalog.equipment.read | Stats (daily price, owned, on hand, replacement value) + tabs (`?tab=`): **Overview** details, attributes CRUD, specifications jsonb as key/value rows · **Pricing** grid history (current/scheduled/past), add price row, price check via `price_rental_line`, price rules that can apply (item/category/global) with create + enable/disable · **Images** upload (resized in the browser first), signed previews, primary, alt text, delete · **Stock** balances per warehouse; bulk: receipt/adjust/write-off; serialized: assets table + register/edit + asset write-off · **Availability** date range + warehouse → `availability_calendar` grid + active reservations with links to orders/projects · **Movements** last 50 + link to ledger · **Maintenance** records + schedule/start/complete/cancel. Tabs hide when the user lacks stock/maintenance/reservation read rights. |
| `/rental/categories` | catalog.equipment.read | Indented tree, item counts, internal cost %, create/sub-category/edit (parent, sort order, slug, icon, %), activate/deactivate, delete (only empty categories). Cycles refused. |
| `/operations/inventory` | inventory.stock.read | Balances DataTable (equipment × warehouse; search; filters warehouse/category/stock low ≤ 5 on hand or none; sort owned/on hand/updated). Receipt/adjust/write-off dialogs. Transfers panel: create draft (lines: bulk qty or one asset per serialized line), ship, receive, discard draft, status filter. |
| `/operations/warehouses` | inventory.warehouses.read | Warehouse cards (address, default/active, stock totals when stock.read), create/edit (one default enforced), locations CRUD (zone/rack/shelf/bin/yard, nesting). |
| `/operations/movements` | inventory.stock.read | Ledger DataTable (type, warehouse, equipment via `?equipmentId=`, date range, search reason/reference) with owned/on-hand effect; "Export CSV" downloads the filtered ledger. |
| `/operations/maintenance` | inventory.maintenance.read | DataTable (status, kind, warehouse, date range overlap, equipment) with start/complete/cancel; "Schedule maintenance" dialog (equipment picker, warehouse, asset for serialized or quantity, kind, period, description). |

## API (`/api/v1`)

| Route | Permission | Notes |
|---|---|---|
| `GET/POST /categories`, `PATCH/DELETE /categories/{id}` | catalog.equipment.read / write | DELETE → 409 when equipment or children exist (deactivate instead) |
| `GET /equipment` | catalog.equipment.read | **Picker contract** for rental/events: `q`, `active`, `categoryId`, `trackingType`, `featured`, pagination; rows carry `id, sku, name, category{id,name}, tracking_type, unit, daily_price, current_price, quantity_total, quantity_on_hand, thumbnail_url` |
| `POST /equipment` | catalog.equipment.write (+ pricing.write if `pricing`) | idempotent; compensates (deletes) when the initial price insert fails |
| `GET/PATCH /equipment/{id}` | read / write | tracking type locked once movements exist |
| `GET/POST /equipment/{id}/pricing` | read / catalog.pricing.write | new rows only (history kept) |
| `GET /equipment/{id}/availability?from&to&warehouseId` | catalog read or stock/reservations read | calendar + reservations (default warehouse when omitted) |
| `GET /equipment/{id}/movements` | inventory.stock.read | |
| `GET/POST /equipment/{id}/images`, `PATCH/DELETE /equipment/{id}/images/{imageId}` | read / write | multipart `file` (png/jpeg/webp ≤ 4 MB; the platform caps request bodies at 4.5 MB), `altText?`, `isPrimary?`; stored with the service client in private bucket `equipment-images` at `<equipmentId>/<uuid>.<ext>`; row inserted with the session client; 10-minute signed URLs; deleting the primary promotes the next |
| `POST /equipment/{id}/attributes`, `PATCH/DELETE /equipment/{id}/attributes/{attrId}` | write | |
| `POST /catalog/price` | catalog.equipment.read | `price_rental_line` → days, base, adjustment %, unit price, line total, deposit (decimal strings) |
| `GET/POST /catalog/price-rules`, `PATCH /catalog/price-rules/{id}` | read / catalog.pricing.write | `?equipmentId` returns item + category + global rules |
| `GET /availability?equipmentId&from&to&warehouseId`, `POST /availability` | catalog read or stock/reservations read | calendar / `check_availability_many` (`{items:[{equipmentId,warehouseId?,quantity,startsAt,endsAt}], excludeSourceId?}`) |
| `GET/POST /warehouses`, `GET/PATCH /warehouses/{id}`, `GET/POST /warehouses/{id}/locations`, `PATCH/DELETE /warehouses/{id}/locations/{locationId}` | inventory.warehouses.read / write | |
| `GET /inventory/balances` | inventory.stock.read | |
| `GET /inventory/movements` (`format=csv`, ≤ 10 000 rows), `POST /inventory/movements` | stock.read / stock.write | POST → `record_inventory_movement` (RECEIPT / ADJUSTMENT / WRITE_OFF only); serialized items: write-off of one asset only |
| `GET/POST /inventory/assets`, `PATCH /inventory/assets/{id}` | stock.read / write | asset insert triggers the RECEIPT movement; status not editable |
| `GET/POST /inventory/transfers`, `GET/DELETE /inventory/transfers/{id}`, `POST …/{id}/ship`, `POST …/{id}/receive` | stock.read / write | `ship_transfer`, `receive_transfer`; DELETE only for DRAFT |
| `GET/POST /inventory/maintenance`, `POST …/{id}/start|complete|cancel` | maintenance.read / write | `schedule_maintenance`, `start_maintenance`, `complete_maintenance`, `cancel_maintenance` |

SQL `22023`/`22P02` errors from functions are returned as `VALIDATION_ERROR` (422); `WE001…WE007` map as usual
and the UI shows the precise SQL message (e.g. "available 4 (owned 6, committed 2)").

## Migration 20261103000016 (additive, signatures unchanged → no type regeneration)

1. `inventory_transfers.transfer_number` had no generator: `trg_number` assigns `TRF-YYYY-NNNNN`
   via `app.next_document_number('transfer','TRF')` when inserted empty.
2. `schedule_maintenance` called `reserve_inventory`, which asserts `inventory.reservations.write`
   (or rental/events rights). The `technical_manager` role (maintenance.write only) could never schedule.
   The function now does the same balance-row lock + peak check itself under `inventory.maintenance.write`
   and inserts one CONFIRMED `MAINTENANCE` reservation (asset-bound rows keep the exclusion guard → WE002).

## Verification

```
pnpm --filter @wiievent/admin typecheck      # no errors in catalog/inventory files
pnpm --filter @wiievent/validation typecheck # clean
TEST_DATABASE_URL=…/wiievent_catalog node scripts/db/reset.mjs
SKIP_DB_RESET=1 pnpm --filter @wiievent/admin exec vitest run --config vitest.db.config.mts tests/db/catalog-inventory   # 17 passed
pnpm --filter @wiievent/admin exec vitest run tests/unit/catalog-inventory.test.ts                                       # 15 passed
```

## Gaps / notes

- No PDF templates in this module (none specified); `documents.tsx` stubs untouched.
- Photos are prepared in the browser before upload (`src/lib/image-file.ts`): any format the browser can decode, longest edge reduced to 1600 px, re-encoded as WebP (JPEG where WebP encoding is missing). HEIC only works in browsers that decode it (Safari).
- Image width/height are not extracted (no image library); `size_bytes`/`mime_type` are stored.
- Price rows are append-only from the UI (no deactivate button); a wrong row is superseded by a newer `valid_from`.
- "Low stock" is a fixed threshold (`inventory.LOW_STOCK_THRESHOLD = 5` on hand); there are no per-item reorder levels in the schema.
- Transfers cannot be cancelled once shipped (no SQL function for it); drafts can be discarded.
- Embedded PostgREST selects were type-checked against the generated types but not exercised against a live PostgREST in tests (the SQL suite runs on plain Postgres).
