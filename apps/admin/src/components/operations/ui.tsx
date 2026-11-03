"use client";

import { useCallback, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, ChevronLeft, ChevronRight, FileDown } from "lucide-react";
import { AppError } from "@wiievent/shared/errors";
import { Badge, Button, Dialog, DialogContent, DialogTrigger, type ButtonProps } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";
import { addDays, conflictMessage, expiryState, startOfWeek, todayTunis } from "@/server/modules/operations/helpers";
import { date as fmtDate } from "@/lib/format";

/** Error text for toasts: shows the database's own message for WE005 double-booking. */
export function opsErrorMessage(e: unknown): string {
  if (e instanceof AppError) return conflictMessage(e.code, errorMessage(e), e.details);
  return errorMessage(e);
}

/* ───────── form-data helpers ───────── */

export const opt = (fd: FormData, k: string): string | undefined => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
};
/** For PATCH bodies: empty input → null (clears the column). */
export const optNull = (fd: FormData, k: string): string | null => opt(fd, k) ?? null;
export const numOrNull = (fd: FormData, k: string): number | null => {
  const v = opt(fd, k);
  return v === undefined ? null : Number(v);
};
export const checked = (fd: FormData, k: string) => fd.get(k) === "on";

/* ───────── mutations ───────── */

/** Run a mutation with toast feedback and refresh the server components afterwards. */
export function useOpsAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async <T,>(key: string, fn: () => Promise<T>, success?: string): Promise<T | undefined> => {
    setBusy(key);
    try {
      const r = await fn();
      if (success) toast.success(success);
      router.refresh();
      return r;
    } catch (e) {
      toast.error(opsErrorMessage(e));
      return undefined;
    } finally {
      setBusy(null);
    }
  }, [router]);
  return { busy, run };
}

/**
 * Dialog wrapping a native form. `onSubmit` receives the FormData; throwing shows the
 * error inline (WE005 messages included). Returning `false` keeps the dialog open.
 */
export function FormDialog({ trigger, title, description, size = "md", submitLabel = "Save", submitVariant = "accent", onSubmit, children, open: openProp, onOpenChange, success }: {
  trigger?: ReactNode; title: ReactNode; description?: ReactNode; size?: "sm" | "md" | "lg" | "xl"; submitLabel?: string; submitVariant?: ButtonProps["variant"];
  onSubmit: (fd: FormData) => Promise<unknown>; children: ReactNode; open?: boolean; onOpenChange?: (o: boolean) => void; success?: string;
}) {
  const router = useRouter();
  const [inner, setInner] = useState(false);
  const open = openProp ?? inner;
  const setOpen = (o: boolean) => { setInner(o); onOpenChange?.(o); if (!o) setError(null); };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      const r = await onSubmit(fd);
      if (r === false) return;
      if (success) toast.success(success);
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(opsErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent title={title} description={description} size={size}>
        <form onSubmit={submit} className="space-y-4">
          {children}
          {error ? <p role="alert" className="rounded-[12px] bg-danger-050 px-3 py-2 text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant={submitVariant} loading={busy}>{submitLabel}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ───────── PDF ───────── */

export function PdfButton({ url, label = "PDF", variant = "secondary" }: { url: string; label?: string; variant?: ButtonProps["variant"] }) {
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    // Open the tab synchronously so pop-up blockers allow it, then point it at the signed URL.
    const win = window.open("", "_blank");
    try {
      const res = await api.get<{ data: { url: string } }>(url);
      if (win) win.location.href = res.data.url; else window.location.href = res.data.url;
    } catch (e) {
      win?.close();
      toast.error(opsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return <Button variant={variant} loading={busy} onClick={open} leftIcon={<FileDown className="h-4 w-4" />}>{label}</Button>;
}

/* ───────── week navigation (search param `week`, Monday yyyy-MM-dd) ───────── */

export function WeekNav({ week, param = "week" }: { week: string; param?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const go = (w: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (w) next.set(param, w); else next.delete(param);
    router.push(`${pathname}?${next.toString()}`);
  };
  const end = addDays(week, 6);
  return (
    <div className="flex items-center gap-2">
      <Button size="sm" variant="secondary" onClick={() => go(addDays(week, -7))} aria-label="Previous week"><ChevronLeft className="h-4 w-4" /></Button>
      <span className="num text-sm font-semibold text-strong min-w-[180px] text-center">{fmtDate(`${week}T12:00:00Z`)} – {fmtDate(`${end}T12:00:00Z`)}</span>
      <Button size="sm" variant="secondary" onClick={() => go(addDays(week, 7))} aria-label="Next week"><ChevronRight className="h-4 w-4" /></Button>
      <Button size="sm" variant="ghost" onClick={() => go(startOfWeek(todayTunis()))} leftIcon={<CalendarDays className="h-4 w-4" />}>This week</Button>
    </div>
  );
}

/* ───────── expiry badge ───────── */

export function ExpiryBadge({ value, label }: { value: string | null | undefined; label?: string }) {
  const s = expiryState(value);
  if (s === "unknown") return <span className="text-neutral-400">—</span>;
  const text = `${label ? label + " " : ""}${fmtDate(`${value}T12:00:00Z`)}`;
  if (s === "expired") return <Badge tone="danger" dot>Expired {text}</Badge>;
  if (s === "soon") return <Badge tone="warning" dot>{text}</Badge>;
  return <span className="num text-xs text-muted">{text}</span>;
}

export function SectionEmpty({ children }: { children: ReactNode }) {
  return <p className="px-5 pb-5 text-sm text-muted">{children}</p>;
}
