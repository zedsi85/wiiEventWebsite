import { execSync } from "node:child_process";
import path from "node:path";
import { ROOT, DATABASE_URL } from "./_env.mjs";
const out = path.join(ROOT, "packages", "database", "src", "types", "database.ts");
console.log(`[db] generating types from ${DATABASE_URL.replace(/:[^:@/]+@/, ":***@")}`);
const url = DATABASE_URL.includes("sslmode=") ? DATABASE_URL : DATABASE_URL + (DATABASE_URL.includes("?") ? "&" : "?") + "sslmode=disable";
execSync(`pnpm exec supabase gen types typescript --db-url "${url}" --schema public > "${out}"`, { stdio: "inherit", cwd: ROOT });
console.log(`[db] wrote ${path.relative(ROOT, out)}`);
