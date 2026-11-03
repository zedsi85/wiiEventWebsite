"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTrigger, Field, Input, Textarea, cn, type ButtonProps } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";

/** Runs a mutation with busy state, error toast and router refresh. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async <T,>(key: string, fn: () => Promise<T>, success?: string | ((r: T) => string | undefined)): Promise<T | undefined> => {
    setBusy(key);
    try {
      const r = await fn();
      const msg = typeof success === "function" ? success(r) : success;
      if (msg) toast.success(msg);
      router.refresh();
      return r;
    } catch (e) {
      toast.error(errorMessage(e));
      return undefined;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run, router };
}

/** Button opening a dialog that collects a (required) reason. */
export function ReasonDialog({ label, title, description, fieldLabel = "Reason", required = true, confirmLabel = "Confirm", variant = "secondary", icon, onSubmit, size = "md" }: {
  label: ReactNode; title: string; description?: string; fieldLabel?: string; required?: boolean; confirmLabel?: string; variant?: ButtonProps["variant"]; icon?: ReactNode;
  onSubmit: (reason: string) => Promise<unknown>; size?: ButtonProps["size"];
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (required && !reason.trim()) { setError(`${fieldLabel} is required`); return; }
    setBusy(true); setError(null);
    try { await onSubmit(reason.trim()); setOpen(false); setReason(""); } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant={variant} size={size} leftIcon={icon}>{label}</Button></DialogTrigger>
      <DialogContent title={title} description={description} size="sm">
        <div className="space-y-4">
          <Field label={fieldLabel} required={required} htmlFor="reason-text"><Textarea id="reason-text" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Back</Button>
            <Button variant={variant === "danger" ? "danger" : "primary"} loading={busy} onClick={submit}>{confirmLabel}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface SearchHit { id: string; label: string; sub?: string }

function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Async search box returning one selected hit. */
function SearchPicker({ placeholder, fetcher, onSelect, autoFocus }: { placeholder: string; fetcher: (q: string) => Promise<SearchHit[]>; onSelect: (hit: SearchHit) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const dq = useDebounced(q);
  const seq = useRef(0);
  useEffect(() => {
    const id = ++seq.current;
    setLoading(true);
    fetcher(dq).then((h) => { if (id === seq.current) setHits(h); }).catch((e) => toast.error(errorMessage(e))).finally(() => { if (id === seq.current) setLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq]);
  return (
    <div className="space-y-2">
      <div className="flex h-10 items-center gap-2 rounded-full border border-line bg-card px-3.5 focus-within:border-voltage-500">
        <Search className="h-4 w-4 text-neutral-500" />
        <input autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="w-full bg-transparent text-sm outline-none placeholder:text-neutral-400" aria-label={placeholder} />
      </div>
      <ul className="max-h-64 overflow-y-auto divide-y divide-line rounded-[14px] border border-line">
        {hits.length === 0 ? <li className="px-3 py-3 text-sm text-muted">{loading ? "Searching…" : "No match"}</li> : hits.map((h) => (
          <li key={h.id}>
            <button type="button" onClick={() => onSelect(h)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-neutral-050">
              <span className="text-sm font-semibold text-strong">{h.label}</span>
              {h.sub ? <span className="font-mono text-[11px] text-muted">{h.sub}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface EquipmentHit { id: string; sku: string; name: string; trackingType: string; category: string | null }

export function EquipmentPicker({ onSelect, autoFocus }: { onSelect: (e: EquipmentHit) => void; autoFocus?: boolean }) {
  const cache = useRef(new Map<string, EquipmentHit>());
  return (
    <SearchPicker
      autoFocus={autoFocus}
      placeholder="Search equipment by name or SKU…"
      fetcher={async (q) => {
        const res = await api.get<{ data: EquipmentHit[] }>(`/api/v1/rentals/equipment-search?q=${encodeURIComponent(q)}`);
        for (const e of res.data) cache.current.set(e.id, e);
        return res.data.map((e) => ({ id: e.id, label: e.name, sub: `${e.sku}${e.trackingType === "SERIALIZED" ? " · serialized" : ""}` }));
      }}
      onSelect={(h) => { const e = cache.current.get(h.id); if (e) onSelect(e); }}
    />
  );
}

export interface CustomerHit { id: string; customerNumber: string; displayName: string; email: string | null }

export function CustomerPicker({ onSelect }: { onSelect: (c: CustomerHit) => void }) {
  const cache = useRef(new Map<string, CustomerHit>());
  return (
    <SearchPicker
      placeholder="Search customers by name, e-mail or number…"
      fetcher={async (q) => {
        if (!q.trim()) return [];
        const res = await api.get<{ data: CustomerHit[] }>(`/api/v1/customers/search?q=${encodeURIComponent(q)}`);
        for (const c of res.data) cache.current.set(c.id, c);
        return res.data.map((c) => ({ id: c.id, label: c.displayName, sub: [c.customerNumber, c.email].filter(Boolean).join(" · ") }));
      }}
      onSelect={(h) => { const c = cache.current.get(h.id); if (c) onSelect(c); }}
    />
  );
}

/** Small labelled value used in dense panels. */
export function KV({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="eyebrow">{label}</p>
      <p className="mt-0.5 text-sm text-strong num">{children}</p>
    </div>
  );
}

export function NumberInput(props: React.ComponentProps<typeof Input>) {
  return <Input type="number" inputMode="decimal" step="any" {...props} />;
}

/** Open a signed URL returned by a `{ data: { url } }` endpoint in a new tab. */
export async function openSignedUrl(endpoint: string) {
  // Open the tab synchronously (popup blockers) and navigate it once the URL is signed.
  const tab = window.open("", "_blank");
  try {
    const res = await api.get<{ data: { url: string } }>(endpoint);
    if (tab) tab.location.href = res.data.url; else window.location.href = res.data.url;
  } catch (e) {
    tab?.close();
    throw e;
  }
}
