import "server-only";
import { hasServiceRole } from "@/lib/env";
import { supabaseService } from "@/lib/supabase/server";

export interface RateLimiter {
  /** Returns the remaining allowance after this hit (negative when exceeded). */
  hit(bucket: string, limit: number, windowSeconds: number): Promise<number>;
}

/** Postgres-backed fixed window (public.rate_limit_hit → app.rate_limit_hit). Works on serverless without extra infra. */
class PostgresRateLimiter implements RateLimiter {
  async hit(bucket: string, limit: number, windowSeconds: number): Promise<number> {
    const { data, error } = await supabaseService().rpc("rate_limit_hit", { p_bucket: bucket, p_limit: limit, p_window_seconds: windowSeconds });
    if (error) {
      console.warn("[rate-limit] falling back to memory:", error.message);
      return memoryLimiter.hit(bucket, limit, windowSeconds);
    }
    return Number(data);
  }
}

/** In-memory fallback (per instance) for local development without a service key. */
class MemoryRateLimiter implements RateLimiter {
  private hits = new Map<string, { windowStart: number; count: number }>();
  async hit(bucket: string, limit: number, windowSeconds: number): Promise<number> {
    const now = Date.now();
    const windowStart = Math.floor(now / (windowSeconds * 1000)) * windowSeconds * 1000;
    const entry = this.hits.get(bucket);
    if (!entry || entry.windowStart !== windowStart) {
      this.hits.set(bucket, { windowStart, count: 1 });
      if (this.hits.size > 10_000) this.hits.clear();
      return limit - 1;
    }
    entry.count += 1;
    return limit - entry.count;
  }
}

const memoryLimiter = new MemoryRateLimiter();
const pgLimiter = new PostgresRateLimiter();

export function hitRateLimit(bucket: string, limit: number, windowSeconds: number): Promise<number> {
  return (hasServiceRole() ? pgLimiter : memoryLimiter).hit(bucket, limit, windowSeconds);
}
