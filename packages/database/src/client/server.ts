import { createServerClient } from "@supabase/ssr";
import type { Database } from "../types/database";

export interface CookieAdapter {
  getAll(): { name: string; value: string }[];
  setAll(cookies: { name: string; value: string; options?: Record<string, unknown> }[]): void;
}

/** Session-scoped client. RLS applies. Use for everything a signed-in user does. */
export function createServerSupabaseClient(url: string, anonKey: string, cookies: CookieAdapter) {
  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll: () => cookies.getAll(),
      setAll: (list) => {
        try {
          cookies.setAll(list as { name: string; value: string; options?: Record<string, unknown> }[]);
        } catch {
          // Called from a Server Component where cookies are read-only; middleware refreshes the session.
        }
      },
    },
  });
}
