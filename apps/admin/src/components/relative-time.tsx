"use client";

import { dateTime, relative } from "@/lib/format";

/**
 * "3 minutes ago". The server renders it a few seconds before the browser hydrates it, so the words may
 * differ by then: that difference is expected and must not be reported as a hydration error.
 */
export function RelativeTime({ value }: { value: string | null | undefined }) {
  if (!value) return <>—</>;
  return <time dateTime={value} title={dateTime(value)} suppressHydrationWarning>{relative(value)}</time>;
}
