# SQL-level tests

`00_supabase_shim.sql` is applied only to the disposable Docker Postgres used by
`pnpm db:test:reset`. It recreates `auth.users`, `auth.uid()`, the Supabase roles and a
minimal `storage` schema so that the real migrations run unchanged.

Integration tests that exercise RLS and the inventory engine live in
`apps/admin/tests/db/*.test.ts` and use `postgres` (postgres.js) with
`set local role authenticated; set local request.jwt.claims = '{"sub": …}'` to
impersonate users exactly like PostgREST does.
