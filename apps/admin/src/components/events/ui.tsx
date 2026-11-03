"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Dialog, DialogContent, Field, Input, Select, Textarea, type ButtonProps } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";

export const opt = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/** Run a mutation with toast feedback, then refresh the Server Component tree. */
export function useMutate() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const run = async <T,>(fn: () => Promise<T>, success?: string): Promise<T | undefined> => {
    setBusy(true);
    try {
      const r = await fn();
      if (success) toast.success(success);
      router.refresh();
      return r;
    } catch (e) {
      toast.error(errorMessage(e));
      return undefined;
    } finally { setBusy(false); }
  };
  return { busy, run, router };
}

/** Button that POSTs/PATCHes/DELETEs and refreshes. */
export function ActionButton({ action, success, confirmText, children, ...rest }: Omit<ButtonProps, "onClick"> & { action: () => Promise<unknown>; success?: string; confirmText?: string }) {
  const { busy, run } = useMutate();
  return (
    <Button {...rest} loading={busy} onClick={() => { if (confirmText && !confirm(confirmText)) return; void run(action, success); }}>
      {children}
    </Button>
  );
}

/** Dialog asking for a single text (reason, note…) before running an action. */
export function ReasonDialog({ trigger, title, description, label = "Reason", required = true, submitLabel = "Confirm", variant = "danger", onSubmit, success }: {
  trigger: ReactNode; title: string; description?: ReactNode; label?: string; required?: boolean; submitLabel?: string; variant?: ButtonProps["variant"]; onSubmit: (reason: string) => Promise<unknown>; success?: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useMutate();
  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={title} description={description}>
          <form className="space-y-4" onSubmit={async (e) => {
            e.preventDefault();
            const reason = String(new FormData(e.currentTarget).get("reason") ?? "").trim();
            if (required && !reason) { setError(`${label} is required`); return; }
            const ok = await run(() => onSubmit(reason), success);
            if (ok !== undefined) setOpen(false);
          }}>
            <Field label={label} required={required} htmlFor="reason-text" error={error}><Textarea id="reason-text" name="reason" rows={3} autoFocus /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant={variant} loading={busy}>{submitLabel}</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ───────────────────────── Pickers ───────────────────────── */

export interface PersonOption { id: string; full_name: string; email: string; phone?: string | null; job_title?: string | null }

let peopleCache: Promise<PersonOption[]> | null = null;
export function usePeople(initial?: PersonOption[]) {
  const [people, setPeople] = useState<PersonOption[]>(initial ?? []);
  useEffect(() => {
    if (initial?.length) return;
    peopleCache ??= api.get<{ data: PersonOption[] }>("/api/v1/events/people").then((r) => r.data).catch(() => { peopleCache = null; return []; });
    void peopleCache.then(setPeople);
  }, [initial]);
  return people;
}

export function PersonSelect({ name, id, defaultValue, people, emptyLabel = "— Unassigned —", value, onChange }: { name?: string; id?: string; defaultValue?: string | null; people?: PersonOption[]; emptyLabel?: string; value?: string; onChange?: (v: string) => void }) {
  const list = usePeople(people);
  const controlled = value !== undefined ? { value, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange?.(e.target.value) } : { defaultValue: defaultValue ?? "", onChange: onChange ? (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value) : undefined };
  return (
    <Select id={id} name={name} key={list.length} {...controlled}>
      <option value="">{emptyLabel}</option>
      {list.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
    </Select>
  );
}

interface CustomerOption { id: string; displayName: string; customerNumber: string; email: string | null }

/** Search-as-you-type customer picker backed by GET /api/v1/customers/search. */
export function CustomerPicker({ value, onChange, initialLabel }: { value: string | null; onChange: (id: string | null, label?: string) => void; initialLabel?: string }) {
  const [q, setQ] = useState(initialLabel ?? "");
  const [results, setResults] = useState<CustomerOption[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      api.get<{ data: CustomerOption[] }>(`/api/v1/customers/search?q=${encodeURIComponent(q)}&limit=8`).then((r) => setResults(r.data)).catch(() => setResults([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q, open]);
  return (
    <div className="relative">
      <Input value={q} placeholder="Search customers…" onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => { setQ(e.target.value); if (value) onChange(null); }} />
      {open && results.length ? (
        <ul className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-[14px] border border-line bg-card p-1 shadow-[var(--shadow-md)]">
          {results.map((c) => (
            <li key={c.id}>
              <button type="button" className="w-full rounded-[10px] px-3 py-2 text-left text-sm hover:bg-neutral-100" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(c.id, c.displayName); setQ(c.displayName); setOpen(false); }}>
                <span className="font-semibold text-strong">{c.displayName}</span> <span className="font-mono text-[11px] text-muted">{c.customerNumber}</span>
                {c.email ? <span className="block text-xs text-muted">{c.email}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export interface SupplierOption { id: string; name: string; category: string | null }
export function useSuppliers(enabled = true) {
  const [list, setList] = useState<SupplierOption[]>([]);
  useEffect(() => {
    if (!enabled) return;
    api.get<{ data: SupplierOption[] }>("/api/v1/events/suppliers").then((r) => setList(r.data)).catch(() => setList([]));
  }, [enabled]);
  return list;
}

export interface EquipmentOption { id: string; sku: string; name: string; unit: string; dailyPrice: number | null; internalDailyCost: number | null }

/** Equipment search picker for proposal items. */
export function EquipmentPicker({ value, label, onPick }: { value: string | null; label?: string | null; onPick: (e: EquipmentOption | null) => void }) {
  const [q, setQ] = useState(label ?? "");
  const [results, setResults] = useState<EquipmentOption[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      api.get<{ data: EquipmentOption[] }>(`/api/v1/events/equipment?q=${encodeURIComponent(q)}&limit=12`).then((r) => setResults(r.data)).catch(() => setResults([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q, open]);
  return (
    <div className="relative">
      <Input value={q} placeholder="Search equipment by name or SKU…" onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => { setQ(e.target.value); if (value) onPick(null); }} />
      {open && results.length ? (
        <ul className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-[14px] border border-line bg-card p-1 shadow-[var(--shadow-md)]">
          {results.map((e) => (
            <li key={e.id}>
              <button type="button" className="w-full rounded-[10px] px-3 py-2 text-left text-sm hover:bg-neutral-100" onMouseDown={(ev) => ev.preventDefault()} onClick={() => { onPick(e); setQ(e.name); setOpen(false); }}>
                <span className="font-semibold text-strong">{e.name}</span> <span className="font-mono text-[11px] text-muted">{e.sku}</span>
                {e.dailyPrice != null ? <span className="block text-xs text-muted num">{Number(e.dailyPrice).toFixed(3)} TND / day</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Thin progress bar (tabular label). */
export function ProgressBar({ value, label }: { value: number; label?: ReactNode }) {
  return (
    <div>
      {label ? <div className="mb-1 flex items-center justify-between text-xs text-muted"><span>{label}</span><span className="num">{value}%</span></div> : null}
      <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-150" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-voltage-500 transition-[width]" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
    </div>
  );
}
