import { execSync } from "node:child_process";
import { CONTAINER, PORT, DB_NAME } from "./_env.mjs";

function sh(cmd) { return execSync(cmd, { stdio: "pipe" }).toString().trim(); }

const exists = sh(`docker ps -a --filter name=^/${CONTAINER}$ --format '{{.Names}}'`);
if (exists) {
  const running = sh(`docker ps --filter name=^/${CONTAINER}$ --format '{{.Names}}'`);
  if (!running) sh(`docker start ${CONTAINER}`);
  console.log(`[db] container ${CONTAINER} already exists (started).`);
} else {
  sh(`docker run -d --name ${CONTAINER} -e POSTGRES_PASSWORD=postgres -e POSTGRES_USER=postgres -e POSTGRES_DB=${DB_NAME} -p ${PORT}:5432 postgres:16-alpine`);
  console.log(`[db] started ${CONTAINER} on port ${PORT}.`);
}
for (let i = 0; i < 30; i++) {
  try { sh(`docker exec ${CONTAINER} pg_isready -U postgres`); console.log("[db] ready."); process.exit(0); }
  catch { await new Promise((r) => setTimeout(r, 1000)); }
}
console.error("[db] postgres did not become ready"); process.exit(1);
