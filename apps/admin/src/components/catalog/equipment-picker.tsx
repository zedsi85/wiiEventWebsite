"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Badge, cn } from "@wiievent/ui";
import { api } from "@/lib/api-client";
import type { EquipmentOption } from "@/components/inventory/feedback";

interface Row { id: string; sku: string; name: string; tracking_type: "SERIALIZED" | "BULK"; unit: string; category: { name: string } | null }

/** Searchable equipment picker backed by GET /api/v1/equipment?q=. */
export function EquipmentPicker({ value, onChange, trackingType, id, autoFocus }: { value: EquipmentOption | null; onChange: (v: EquipmentOption | null) => void; trackingType?: "SERIALIZED" | "BULK"; id?: string; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ pageSize: "12", active: "true", sort: "name", order: "asc" });
        if (q.trim()) params.set("q", q.trim());
        if (trackingType) params.set("trackingType", trackingType);
        const res = await api.get<{ data: Row[] }>(`/api/v1/equipment?${params}`);
        if (n === seq.current) setRows(res.data);
      } catch { if (n === seq.current) setRows([]); } finally { if (n === seq.current) setLoading(false); }
    }, 200);
    return () => clearTimeout(t);
  }, [q, open, trackingType]);

  if (value) {
    return (
      <div className="flex h-11 items-center justify-between gap-2 rounded-[14px] border border-line bg-card px-3.5 text-sm">
        <span className="min-w-0 truncate"><span className="font-semibold text-strong">{value.name}</span> <span className="font-mono text-[11px] text-muted">{value.sku}</span></span>
        <button type="button" onClick={() => onChange(null)} className="text-muted hover:text-strong" aria-label="Change equipment"><X className="h-4 w-4" /></button>
      </div>
    );
  }
  return (
    <div className="relative">
      <div className="flex h-11 items-center gap-2 rounded-[14px] border border-line bg-card px-3.5 focus-within:border-voltage-500">
        <Search className="h-4 w-4 text-neutral-500" />
        <input id={id} autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Search equipment by name or SKU…" className="w-full bg-transparent text-sm outline-none placeholder:text-neutral-400" autoComplete="off" />
      </div>
      {open ? (
        <ul className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-[14px] border border-line bg-card p-1 shadow-[var(--shadow-md)]">
          {loading && rows.length === 0 ? <li className="px-3 py-2 text-xs text-muted">Searching…</li> : null}
          {!loading && rows.length === 0 ? <li className="px-3 py-2 text-xs text-muted">No equipment found.</li> : null}
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange({ id: r.id, sku: r.sku, name: r.name, tracking_type: r.tracking_type, unit: r.unit }); setOpen(false); setQ(""); }}
                className={cn("flex w-full items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left text-sm hover:bg-neutral-100")}>
                <span className="min-w-0"><span className="block truncate font-semibold text-strong">{r.name}</span><span className="block font-mono text-[11px] text-muted">{r.sku}{r.category ? ` · ${r.category.name}` : ""}</span></span>
                <Badge tone={r.tracking_type === "SERIALIZED" ? "voltage" : "neutral"}>{r.tracking_type === "SERIALIZED" ? "Serialized" : "Bulk"}</Badge>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
