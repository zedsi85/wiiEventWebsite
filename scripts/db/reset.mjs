import fs from "node:fs";
import { recreateDatabase, connect, applyFile, migrate, SHIM_FILE, SEED_FILE } from "./lib.mjs";
console.log("[db] recreating test database…");
await recreateDatabase();
const sql = connect();
try {
  console.log("[db] applying Supabase auth/storage shim (test-only)…");
  await applyFile(sql, SHIM_FILE);
  console.log("[db] applying migrations…");
  await migrate(sql, { onlyNew: false });
  if (fs.existsSync(SEED_FILE) && !process.argv.includes("--no-seed")) {
    console.log("[db] applying seed…");
    await applyFile(sql, SEED_FILE);
  }
  console.log("[db] done.");
} finally { await sql.end(); }
