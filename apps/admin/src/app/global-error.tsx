"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#F4F1EA", color: "#2A2A30", margin: 0, minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <main style={{ maxWidth: 440, padding: 32, background: "#fff", border: "1px solid #E2DFD8", borderRadius: 20 }}>
          <p style={{ fontFamily: "monospace", fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: "#76767F", margin: 0 }}>Wii Event Admin</p>
          <h1 style={{ fontSize: 22, margin: "12px 0 8px", color: "#0B0B0D" }}>Something went wrong</h1>
          <p style={{ fontSize: 14, lineHeight: 1.5, margin: 0 }}>The error has been recorded{error.digest ? ` (ref. ${error.digest})` : ""}. Try again, or contact an administrator if it persists.</p>
          <button onClick={() => reset()} style={{ marginTop: 20, background: "#0B0B0D", color: "#fff", border: 0, borderRadius: 999, padding: "12px 22px", fontWeight: 700, cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
