import { execSync } from "node:child_process";
import { CONTAINER } from "./_env.mjs";
try { execSync(`docker rm -f ${CONTAINER}`, { stdio: "pipe" }); console.log(`[db] removed ${CONTAINER}`); }
catch { console.log(`[db] ${CONTAINER} not running`); }
