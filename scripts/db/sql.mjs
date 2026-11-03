// Usage: node scripts/db/sql.mjs "select 1"   |   node scripts/db/sql.mjs -f file.sql
import fs from "node:fs";
import { connect } from "./lib.mjs";
const args = process.argv.slice(2);
const text = args[0] === "-f" ? fs.readFileSync(args[1], "utf8") : args.join(" ");
const sql = connect();
try { const rows = await sql.unsafe(text); console.log(JSON.stringify(rows, null, 2)); }
catch (e) { console.error(e.message); process.exit(1); }
finally { await sql.end(); }
