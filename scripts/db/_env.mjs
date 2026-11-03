import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, "..", "..");
config({ path: path.join(ROOT, ".env"), quiet: true });
config({ path: path.join(ROOT, ".env.test"), quiet: true });

export const CONTAINER = process.env.TEST_PG_CONTAINER ?? "wiievent-test-pg";
export const PORT = process.env.TEST_PG_PORT ?? "54339";
export const DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? `postgresql://postgres:postgres@127.0.0.1:${PORT}/${process.env.TEST_PG_DB ?? "wiievent_test"}`;
export const DB_NAME = process.env.TEST_PG_DB ?? new URL(DATABASE_URL).pathname.replace(/^\//, "").split("?")[0] ?? "wiievent_test";
export const ADMIN_URL = DATABASE_URL.replace(/\/[^/]+$/, "/postgres");
