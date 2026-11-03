"use client";

import { useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Download, ExternalLink, Upload } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea, type ButtonVariant } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";

/** Date range (+ optional division) filters bound to the URL. */
export function RangeFilters({ from, to, division, showDivision = true }: { from: string; to: string; division?: string | null; showDivision?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const push = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    next.set("from", from); next.set("to", to);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
  };
  const year = new Date().getFullYear();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input type="date" value={from} onChange={(e) => e.target.value && push({ from: e.target.value })} className="h-10 w-40 text-[13px]" aria-label="From date" />
      <span className="text-xs text-muted">→</span>
      <Input type="date" value={to} onChange={(e) => e.target.value && push({ to: e.target.value })} className="h-10 w-40 text-[13px]" aria-label="To date" />
      <Select value="" onChange={(e) => { const v = e.target.value; if (!v) return; const [f, t] = v.split("|"); push({ from: f!, to: t! }); }} className="h-10 w-36 text-[13px]" aria-label="Preset range">
        <option value="">Presets…</option>
        <option value={`${year}-01-01|${year}-12-31`}>This year</option>
        <option value={`${year - 1}-01-01|${year - 1}-12-31`}>Last year</option>
        {[1, 2, 3, 4].map((q) => <option key={q} value={`${year}-${String((q - 1) * 3 + 1).padStart(2, "0")}-01|${year}-${String(q * 3).padStart(2, "0")}-${q === 1 || q === 4 ? "31" : "30"}`}>Q{q} {year}</option>)}
      </Select>
      {showDivision ? (
        <Select value={division ?? ""} onChange={(e) => push({ division: e.target.value })} className="h-10 w-44 text-[13px]" aria-label="Division">
          <option value="">Both divisions</option>
          <option value="RENTAL">Rental</option>
          <option value="EVENT_PRODUCTION">Event production</option>
        </Select>
      ) : null}
    </div>
  );
}

/** URL-bound date filter (single param). */
export function DateParam({ param, label }: { param: string; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <Input type="date" aria-label={label} title={label} value={params.get(param) ?? ""} className="h-10 w-40 text-[13px]"
      onChange={(e) => {
        const next = new URLSearchParams(params.toString());
        if (e.target.value) next.set(param, e.target.value); else next.delete(param);
        next.delete("page");
        router.push(`${pathname}?${next.toString()}`);
      }} />
  );
}

/** A dialog asking for a mandatory reason, then running `onConfirm`. */
export function ReasonDialog({ trigger, title, description, label = "Reason", confirmLabel, variant = "danger", optional = false, onConfirm, open: controlledOpen, onOpenChange }: {
  trigger?: ReactNode; title: string; description?: string; label?: string; confirmLabel: string; variant?: ButtonVariant; optional?: boolean; onConfirm: (reason: string) => Promise<void>;
  open?: boolean; onOpenChange?: (open: boolean) => void;
}) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (o: boolean) => { setInnerOpen(o); onOpenChange?.(o); };
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!optional && !reason.trim()) { setError("Please give a reason."); return; }
    setBusy(true); setError(null);
    try { await onConfirm(reason.trim()); setOpen(false); setReason(""); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent title={title} description={description} size="sm">
        <form onSubmit={submit} className="space-y-4">
          <Field label={label} required={!optional} htmlFor="reason-text"><Textarea id="reason-text" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus maxLength={1000} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Back</Button><Button type="submit" variant={variant} loading={busy}>{confirmLabel}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Calls a GET endpoint returning `{ data: { url } }` and opens the signed URL. */
export function SignedUrlButton({ endpoint, label, variant = "secondary", icon = "download", size = "md" }: { endpoint: string; label: string; variant?: ButtonVariant; icon?: "download" | "open"; size?: "sm" | "md" }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const go = async () => {
    setBusy(true);
    // Open the tab synchronously so pop-up blockers allow it, then point it at the signed URL.
    const win = window.open("about:blank", "_blank");
    try {
      const res = await api.get<{ data: { url: string } }>(endpoint);
      if (win) win.location.href = res.data.url; else window.location.href = res.data.url;
      router.refresh();
    } catch (err) { win?.close(); toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  const Icon = icon === "download" ? Download : ExternalLink;
  return <Button variant={variant} size={size} loading={busy} onClick={go} leftIcon={<Icon className="h-4 w-4" />}>{label}</Button>;
}

/** Uploads one file (multipart field `file`) to `endpoint`. */
export function UploadButton({ endpoint, label, accept = "application/pdf,image/png,image/jpeg,image/webp", size = "sm" }: { endpoint: string; label: string; accept?: string; size?: "sm" | "md" }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch(endpoint, { method: "POST", body: fd, credentials: "same-origin" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? `Upload failed (${res.status})`);
      }
      toast.success("File uploaded");
      router.refresh();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  };
  return (
    <>
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      <Button variant="secondary" size={size} loading={busy} onClick={() => ref.current?.click()} leftIcon={<Upload className="h-4 w-4" />}>{label}</Button>
    </>
  );
}

/** Link styled as a secondary button for CSV downloads (cookies carry the session). */
export function CsvLink({ href, label = "Export CSV" }: { href: string; label?: string }) {
  return (
    <a href={href} download className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-card px-3.5 text-[13px] font-semibold text-strong hover:bg-neutral-050">
      <Download className="h-3.5 w-3.5" />{label}
    </a>
  );
}

/** Runs an API action with toast + refresh. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>, success: string) => {
    setBusy(key);
    try { await fn(); toast.success(success); router.refresh(); return true; } catch (err) { toast.error(errorMessage(err)); return false; } finally { setBusy(null); }
  };
  return { busy, run };
}

export const opt = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
