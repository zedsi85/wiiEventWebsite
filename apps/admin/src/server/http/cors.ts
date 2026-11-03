import { allowedOrigins } from "@/lib/env";

export function isOriginAllowed(origin: string): boolean {
  const list = allowedOrigins();
  if (list.includes("*")) return true;
  try {
    const o = new URL(origin).origin;
    return list.some((a) => a === o);
  } catch {
    return false;
  }
}

export function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !isOriginAllowed(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Idempotency-Key, X-Request-Id",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}
