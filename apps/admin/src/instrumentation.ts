import * as Sentry from "@sentry/nextjs";

export async function register() {
  // The Vercel Sentry integration sets NEXT_PUBLIC_SENTRY_DSN only; the server uses it too.
  const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({ dsn, environment: process.env.NEXT_PUBLIC_ENVIRONMENT === "training" ? "training" : process.env.VERCEL_ENV ?? process.env.NODE_ENV, tracesSampleRate: 0.2, sendDefaultPii: false });
}

export const onRequestError = Sentry.captureRequestError;
