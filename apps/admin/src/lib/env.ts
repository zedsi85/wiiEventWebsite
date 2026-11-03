import { z } from "zod";

/** Variables safe for the browser (NEXT_PUBLIC_*). Evaluated lazily so builds without envs still succeed. */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(10),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_WEBSITE_URL: z.string().url().default("https://wiievent.com"),
  NEXT_PUBLIC_SENTRY_DSN: z.string().optional(),
});

const serverSchema = publicSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10).optional(),
  SUPABASE_DB_URL: z.string().optional(),
  PUBLIC_API_ALLOWED_ORIGINS: z.string().default("https://wiievent.com,https://www.wiievent.com"),
  APP_TIMEZONE: z.string().default("Africa/Tunis"),
  APP_DEFAULT_CURRENCY: z.string().default("TND"),
  APP_SIGNING_SECRET: z.string().min(16).optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("WiiEvent <no-reply@wiievent.com>"),
  OPS_NOTIFICATION_EMAILS: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  INNGEST_EVENT_KEY: z.string().optional(),
  INNGEST_SIGNING_KEY: z.string().optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

let cachedPublic: PublicEnv | null = null;
let cachedServer: ServerEnv | null = null;

export function publicEnv(): PublicEnv {
  if (!cachedPublic) {
    cachedPublic = publicSchema.parse({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      NEXT_PUBLIC_WEBSITE_URL: process.env.NEXT_PUBLIC_WEBSITE_URL,
      NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    });
  }
  return cachedPublic;
}

export function serverEnv(): ServerEnv {
  if (typeof window !== "undefined") throw new Error("serverEnv() is server-only");
  if (!cachedServer) cachedServer = serverSchema.parse(process.env);
  return cachedServer;
}

export function allowedOrigins(): string[] {
  return serverEnv().PUBLIC_API_ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean);
}

export function hasServiceRole(): boolean {
  return Boolean(serverEnv().SUPABASE_SERVICE_ROLE_KEY);
}
