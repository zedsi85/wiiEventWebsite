export type { Database, Tables, TablesInsert, TablesUpdate, Enums } from "./types/database";
export type { TypedSupabaseClient } from "./client/types";
export { createBrowserSupabaseClient } from "./client/browser";
export { createServerSupabaseClient, type CookieAdapter } from "./client/server";
export { createServiceSupabaseClient } from "./client/service";
