import { NextResponse } from "next/server";
import { supabaseService } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Liveness + database reachability for uptime monitors. Anonymous callers have no
 * table access (default-deny RLS), so the probe uses the server-only service client.
 */
export async function GET() {
  const started = Date.now();
  let database: "ok" | "error" | "unconfigured" = "ok";
  if (!hasServiceRole()) {
    database = "unconfigured";
  } else {
    try {
      const { error } = await supabaseService().from("settings").select("key").eq("key", "company.defaults").limit(1);
      if (error) database = "error";
    } catch {
      database = "error";
    }
  }
  const ok = database === "ok";
  return NextResponse.json(
    { status: ok ? "ok" : "degraded", database, version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev", latencyMs: Date.now() - started, time: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
