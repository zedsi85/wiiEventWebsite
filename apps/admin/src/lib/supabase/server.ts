import "server-only";
import { cookies } from "next/headers";
import { createServerSupabaseClient, createServiceSupabaseClient, type TypedSupabaseClient } from "@wiievent/database";
import { publicEnv, serverEnv } from "@/lib/env";

/** Session-scoped client for Server Components, Server Actions and Route Handlers. RLS applies. */
export async function supabaseServer(): Promise<TypedSupabaseClient> {
  const store = await cookies();
  const env = publicEnv();
  return createServerSupabaseClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    getAll: () => store.getAll(),
    setAll: (list) => {
      for (const { name, value, options } of list) store.set(name, value, options as Parameters<typeof store.set>[2]);
    },
  });
}

let serviceClient: TypedSupabaseClient | null = null;

/**
 * Service-role client. Bypasses RLS. Only for: public website endpoints, background jobs,
 * user administration, idempotency/rate-limit bookkeeping. Throws when the key is absent.
 */
export function supabaseService(): TypedSupabaseClient {
  const env = serverEnv();
  if (!env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  if (!serviceClient) serviceClient = createServiceSupabaseClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  return serviceClient;
}
