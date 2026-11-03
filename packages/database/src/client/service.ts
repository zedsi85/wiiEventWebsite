import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";

/**
 * Service-role client. Bypasses RLS. Server only.
 * Allowed call sites: public website endpoints, background jobs, user administration.
 */
export function createServiceSupabaseClient(url: string, serviceRoleKey: string) {
  if (typeof window !== "undefined") throw new Error("Service client must never be created in the browser");
  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
