import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  transpilePackages: ["@wiievent/shared", "@wiievent/validation", "@wiievent/database", "@wiievent/ui"],
  serverExternalPackages: ["@react-pdf/renderer", "postgres"],
  // pdfkit (used by @react-pdf/renderer) loads its built-in fonts at run time through
  // createRequire("#standard-fonts/Helvetica"), which file tracing cannot follow. Without these files the
  // deployed functions fail with "Cannot find module …/pdfkit/js/standard-fonts/Helvetica.cjs".
  outputFileTracingIncludes: {
    "/**": ["../../node_modules/.pnpm/pdfkit@*/node_modules/pdfkit/js/standard-fonts/**/*.cjs"],
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }, { protocol: "http", hostname: "127.0.0.1" }],
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

// Only engage the Sentry build plugin when Sentry is configured; keeps local builds lean.
const sentryEnabled = Boolean(process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_AUTH_TOKEN);

export default sentryEnabled ? withSentryConfig(config, {
  silent: true,
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  // Only upload source maps when a token is present (CI); never fail local builds.
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  disableLogger: true,
  widenClientFileUpload: true,
  telemetry: false,
}) : config;
