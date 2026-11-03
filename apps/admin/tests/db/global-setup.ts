import { execSync } from "node:child_process";
import path from "node:path";

export default function setup() {
  if (process.env.SKIP_DB_RESET === "1") return;
  const root = path.resolve(__dirname, "../../../..");
  execSync("node scripts/db/reset.mjs", { cwd: root, stdio: "inherit" });
}
