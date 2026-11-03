#!/usr/bin/env node
/**
 * Creates (or promotes) a Super Admin account using the service-role key.
 * Usage: node scripts/create-admin.mjs --email admin@wiievent.com --password 'StrongPass123!' --name "Admin"
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from apps/admin/.env.local (or the environment).
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(here, "..", ".env.local"), quiet: true });

const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1]] : [])).filter((x) => x.length));
const email = args.email;
const password = args.password;
const name = args.name ?? "Super Admin";
const roleCode = args.role ?? "super_admin";
if (!email || !password) { console.error("Usage: --email <email> --password <password> [--name <name>] [--role super_admin]"); process.exit(1); }

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required"); process.exit(1); }

const supabase = createClient(url, key, { auth: { persistSession: false } });
let userId;
const { data: created, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
if (error) {
  if (!/already/i.test(error.message)) { console.error("createUser failed:", error.message); process.exit(1); }
  const { data: list } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  userId = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
  if (!userId) { console.error("User exists but could not be found"); process.exit(1); }
  await supabase.auth.admin.updateUserById(userId, { password });
  console.log(`[admin] existing user ${email} password updated`);
} else {
  userId = created.user.id;
  console.log(`[admin] created ${email}`);
}
const { data: role } = await supabase.from("roles").select("id").eq("code", roleCode).single();
if (!role) { console.error(`Role ${roleCode} not found — run migrations first`); process.exit(1); }
await supabase.from("profiles").update({ full_name: name, is_active: true }).eq("id", userId);
const { error: rErr } = await supabase.from("user_roles").upsert({ user_id: userId, role_id: role.id });
if (rErr) { console.error("role assignment failed:", rErr.message); process.exit(1); }
console.log(`[admin] ${email} now has role ${roleCode}. Sign in at ${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/login`);
