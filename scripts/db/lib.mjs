import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { ROOT, DATABASE_URL, ADMIN_URL, DB_NAME } from "./_env.mjs";

export const MIGRATIONS_DIR = path.join(ROOT, "supabase", "migrations");
export const SHIM_FILE = path.join(ROOT, "supabase", "tests", "00_supabase_shim.sql");
export const SEED_FILE = path.join(ROOT, "supabase", "seed.sql");

export function listMigrations() {
  return fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
}

export async function recreateDatabase() {
  const admin = postgres(ADMIN_URL, { max: 1, onnotice: () => {} });
  try {
    await admin.unsafe(`select pg_terminate_backend(pid) from pg_stat_activity where datname = '${DB_NAME}' and pid <> pg_backend_pid()`);
    await admin.unsafe(`drop database if exists "${DB_NAME}"`);
    await admin.unsafe(`create database "${DB_NAME}"`);
  } finally { await admin.end(); }
}

export async function applyFile(sql, file) {
  const text = fs.readFileSync(file, "utf8");
  const t0 = Date.now();
  await sql.unsafe(text);
  console.log(`  ✓ ${path.relative(ROOT, file)} (${Date.now() - t0} ms)`);
}

export async function ensureMigrationTable(sql) {
  await sql.unsafe(`create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (
      version text primary key, statements text[], name text, inserted_at timestamptz default now())`);
}

export async function appliedVersions(sql) {
  const rows = await sql`select version from supabase_migrations.schema_migrations`;
  return new Set(rows.map((r) => r.version));
}

export async function migrate(sql, { onlyNew = true } = {}) {
  await ensureMigrationTable(sql);
  const done = onlyNew ? await appliedVersions(sql) : new Set();
  for (const f of listMigrations()) {
    const version = f.split("_")[0];
    if (done.has(version)) continue;
    await applyFile(sql, path.join(MIGRATIONS_DIR, f));
    await sql`insert into supabase_migrations.schema_migrations (version, name) values (${version}, ${f}) on conflict do nothing`;
  }
}

export function connect(url = DATABASE_URL) {
  return postgres(url, { max: 1, onnotice: () => {} });
}
