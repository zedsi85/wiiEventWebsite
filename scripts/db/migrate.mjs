import { connect, migrate } from "./lib.mjs";
const sql = connect();
try { await migrate(sql); console.log("[db] migrations up to date."); } finally { await sql.end(); }
