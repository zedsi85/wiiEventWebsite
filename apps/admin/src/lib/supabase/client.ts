"use client";

import { createBrowserSupabaseClient, type TypedSupabaseClient } from "@wiievent/database";

let client: TypedSupabaseClient | null = null;

export function supabaseBrowser(): TypedSupabaseClient {
  if (!client) {
    client = createBrowserSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  }
  return client;
}
