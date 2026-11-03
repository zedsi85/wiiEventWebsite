// Regenerates docs/database/SCHEMA.md from the test database.
// Usage: node scripts/db/schema-doc.mjs > docs/database/SCHEMA.md
import postgres from "postgres";
import { DATABASE_URL } from "./_env.mjs";

const sql = postgres(DATABASE_URL, { max: 1, onnotice: () => {} });
const tables = await sql`select c.relname as name, obj_description(c.oid) as comment from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by 1`;
const cols = await sql`select table_name, column_name, data_type, udt_name, is_nullable, column_default from information_schema.columns where table_schema='public' order by table_name, ordinal_position`;
const fns = await sql`select p.proname as name, pg_get_function_identity_arguments(p.oid) as args, pg_get_function_result(p.oid) as result, n.nspname as schema from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','app') and p.prokind='f' order by n.nspname, p.proname`;
const enums = await sql`select t.typname, array_agg(e.enumlabel order by e.enumsortorder) as labels from pg_type t join pg_enum e on e.enumtypid=t.oid join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' group by t.typname order by 1`;
const views = await sql`select table_name from information_schema.views where table_schema='public' order by 1`;
const byTable = {};
for (const c of cols) (byTable[c.table_name] ??= []).push(c);
const out = [];
out.push(`# Database schema reference\n\nGenerated from the migrations in \`supabase/migrations\` (${tables.length} tables, ${views.length} views, ${enums.length} enums). Regenerate with \`node scripts/db/schema-doc.mjs > docs/database/SCHEMA.md\`.\n`);
out.push("Conventions: UUID primary keys, `timestamptz` in UTC, `numeric(14,3)` money (TND millimes), explicit status enums, `created_by/updated_by` actor columns, row-level security forced on every table (policies use `app.has_permission()`), audit triggers on sensitive tables.\n");
out.push("## Enums\n");
for (const e of enums) out.push(`- \`${e.typname}\`: ${e.labels.join(", ")}`);
out.push("\n## Tables\n");
for (const t of tables) {
  out.push(`### ${t.name}\n`);
  if (t.comment) out.push(t.comment + "\n");
  out.push("| Column | Type | Null | Default |\n| --- | --- | --- | --- |");
  for (const c of byTable[t.name] ?? []) {
    const type = c.data_type === "USER-DEFINED" ? c.udt_name : c.data_type === "ARRAY" ? c.udt_name.replace(/^_/, "") + "[]" : c.data_type;
    out.push(`| ${c.column_name} | ${type} | ${c.is_nullable === "YES" ? "yes" : ""} | ${c.column_default ? "`" + c.column_default.replace(/\|/g, "\\|").slice(0, 60) + "`" : ""} |`);
  }
  out.push("");
}
out.push("## Views\n");
for (const v of views) out.push(`- \`${v.table_name}\``);
out.push("\n## Functions\n\nPublic functions are callable through PostgREST (`supabase.rpc`) by authenticated users holding the permissions asserted inside; `app.*` functions are internal.\n");
for (const f of fns) out.push(`- \`${f.schema}.${f.name}(${f.args})\` → ${f.result}`);
console.log(out.join("\n"));
await sql.end();
