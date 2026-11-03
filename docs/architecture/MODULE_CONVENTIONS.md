# Module conventions (admin app)

Every business domain is a self-contained module. Follow this layout so the
OpenAPI document, permissions, audit trail and UI stay consistent.

```
packages/validation/src/<domain>.ts                 Zod schemas (request bodies, query params, response shapes)
apps/admin/src/server/modules/<domain>/service.ts   Business logic: typed Supabase queries + RPC calls, throws AppError
apps/admin/src/server/modules/<domain>/routes.ts    defineRoute() definitions (one export per endpoint)
apps/admin/src/server/modules/<domain>/documents.tsx PDF templates (optional) → registerGenerator()
apps/admin/src/app/api/v1/<resource>/route.ts       Next.js route files re-exporting the handlers
apps/admin/src/app/(admin)/<section>/<page>/page.tsx Server Component pages (data fetching with the session client)
apps/admin/src/app/(admin)/<section>/<page>/*.tsx   Client components (tables, dialogs, forms)
apps/admin/tests/db/<domain>.test.ts                SQL-level tests (RLS, workflow functions) — optional per module
apps/admin/tests/unit/<domain>.test.ts              Service/schema unit tests
```

Register new route modules in `apps/admin/src/server/api/all-routes.ts` and PDF
generators in `apps/admin/src/server/pdf/all-generators.ts`.

## Rules

1. **Never trust client numbers.** Prices, totals, tax and availability come from
   the database functions (`price_rental_line`, `check_availability*`, triggers that
   recompute line totals). The API accepts quantities, ids and dates, not amounts
   — except for explicit manual entries (expenses, manual proposal unit prices,
   discounts) which are validated with `money` / `percent` schemas.
2. **Workflow transitions go through SQL functions** (`confirm_rental_order`,
   `transition_rental_order`, `approve_event_proposal`, `issue_invoice`, …). The
   service calls `db.rpc(...)` and wraps the result with `throwIfError`. Postgres
   custom SQLSTATEs (`WE001`…`WE007`) are mapped to `AppError` automatically.
3. **Permissions**: every `defineRoute` declares `permission` (any-of). The same
   code is used by RLS. Pages call `requirePermission(...)` and hide actions with
   `hasPermission(actor, code)`.
4. **Pagination**: list endpoints accept `pageQuery` (`page`, `pageSize`, `sort`,
   `order`, `q`) and return `Paginated<T>`. Use `applyPage()` with an explicit
   allow-list of sortable columns.
5. **Mutations** are `POST`/`PATCH`/`DELETE` with Zod bodies; add
   `audit: { action, entityType }` so `user_activity_logs` captures them. Mark
   create endpoints `idempotent: true`.
6. **Responses** are camelCase JSON when the service maps rows; raw table rows
   (snake_case) are acceptable for internal admin lists. Money is a decimal string.
7. **Pages** are Server Components that read with the session client (RLS applies)
   and pass plain data to client components. Client components mutate through
   `api.*` from `@/lib/api-client` and then call `router.refresh()`.
8. **UI**: use `@wiievent/ui` primitives (`PageHeader`, `Panel`, `DataTable`,
   `Badge statusTone(...)`, `Dialog`, `Field`…). No decorative charts, no fake
   numbers, every button does something.
9. **Documents**: build PDFs with `BrandedDocument`, `LinesTable`, `Totals` from
   `@/server/pdf/base`, store with `renderAndStore`, expose a `GET …/pdf` route
   that returns a short-lived signed URL.
10. **Tests**: integration tests run against the disposable Postgres
    (`pnpm db:test:reset`, `pnpm --filter @wiievent/admin test:db`). Impersonate
    users with `asUser(sql, user, tx => …)` from `tests/db/helpers.ts`.

## Error envelope

```json
{ "error": { "code": "INSUFFICIENT_STOCK", "message": "…", "details": {…}, "requestId": "…" } }
```

Codes: VALIDATION_ERROR 422 · UNAUTHENTICATED 401 · FORBIDDEN 403 · NOT_FOUND 404 ·
CONFLICT / INVALID_STATE_TRANSITION / INSUFFICIENT_STOCK / ASSET_UNAVAILABLE /
STAFF_DOUBLE_BOOKED / DOCUMENT_IMMUTABLE / IDEMPOTENCY_CONFLICT 409 · RATE_LIMITED 429 ·
INTEGRATION_UNAVAILABLE 503 · INTERNAL_ERROR 500.
