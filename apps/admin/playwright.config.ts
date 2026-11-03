import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

/**
 * End-to-end suite against a local stack (see docs/deployment/LOCAL_STACK.md):
 *   - Supabase (`npx supabase start`) with apps/admin/.env.local pointing at it
 *   - the admin app on :3000 (started here unless already running)
 *   - the static website on :8000 (python3 -m http.server, started here unless already running)
 */
const ADMIN_URL = process.env.E2E_ADMIN_URL ?? "http://localhost:3000";
const WEBSITE_URL = process.env.E2E_WEBSITE_URL ?? "http://localhost:8000";
// supabase-js needs a global WebSocket: native from Node 22, behind a flag on Node 20.
const nodeMajor = Number(process.versions.node.split(".")[0]);
const devEnv: Record<string, string> = nodeMajor < 22 ? { NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --experimental-websocket`.trim() } : {};

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: ADMIN_URL, trace: "retain-on-failure", screenshot: "only-on-failure", ...devices["Desktop Chrome"] },
  projects: [{ name: "chromium" }],
  webServer: [
    { command: "pnpm dev", url: `${ADMIN_URL}/login`, reuseExistingServer: true, timeout: 180_000, env: devEnv },
    { command: "python3 -m http.server 8000", cwd: path.resolve(__dirname, "../website"), url: WEBSITE_URL, reuseExistingServer: true, timeout: 30_000 },
  ],
});
