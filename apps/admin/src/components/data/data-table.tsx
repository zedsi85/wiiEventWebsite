"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button, EmptyState, Select, TBody, TD, TH, THead, TR, Table, cn } from "@wiievent/ui";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  align?: "left" | "right" | "center";
  className?: string;
  width?: string;
}

export interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  total: number;
  page: number;
  pageSize: number;
  sort?: string;
  order?: "asc" | "desc";
  rowKey: (row: T) => string;
  rowHref?: (row: T) => string | undefined;
  searchPlaceholder?: string;
  filters?: ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  toolbar?: ReactNode;
  dense?: boolean;
}

/**
 * Server-driven table. Sorting, pagination and search are stored in the URL so
 * Server Components fetch exactly what is shown; the client only manipulates search params.
 */
export function DataTable<T>({ rows, columns, total, page, pageSize, sort, order, rowKey, rowHref, searchPlaceholder, filters, emptyTitle, emptyDescription, emptyAction, toolbar, dense }: DataTableProps<T>) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  useEffect(() => setQ(params.get("q") ?? ""), [params]);

  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === "") next.delete(k); else next.set(k, v); }
    if (!("page" in patch)) next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
  };
  const toggleSort = (key: string) => {
    if (sort === key) setParams({ sort: key, order: order === "asc" ? "desc" : "asc" });
    else setParams({ sort: key, order: "asc" });
  };
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <form
          onSubmit={(e) => { e.preventDefault(); setParams({ q }); }}
          className="flex h-10 w-full max-w-sm items-center gap-2 rounded-full border border-line bg-card px-3.5 focus-within:border-voltage-500 focus-within:shadow-[0_0_0_3px_var(--voltage-050)]"
        >
          <Search className="h-4 w-4 text-neutral-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder ?? "Search…"} className="w-full bg-transparent text-sm outline-none placeholder:text-neutral-400" aria-label="Search" />
          {q ? <button type="button" onClick={() => { setQ(""); setParams({ q: null }); }} className="text-xs text-muted hover:text-strong">Clear</button> : null}
        </form>
        <div className="flex flex-wrap items-center gap-2">{filters}{toolbar}</div>
      </div>

      {rows.length === 0 ? (
        <EmptyState title={emptyTitle ?? "Nothing here yet"} description={emptyDescription ?? (params.get("q") ? "Try a different search or clear the filters." : undefined)} action={emptyAction} />
      ) : (
        <div className="panel overflow-hidden">
          <Table>
            <THead>
              <tr>
                {columns.map((c) => (
                  <TH key={c.key} align={c.align} className={c.className} style={c.width ? { width: c.width } : undefined}>
                    {c.sortable ? (
                      <button type="button" onClick={() => toggleSort(c.key)} className={cn("inline-flex items-center gap-1 hover:text-strong", sort === c.key && "text-strong")}>
                        {c.header}
                        {sort === c.key ? (order === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-50" />}
                      </button>
                    ) : c.header}
                  </TH>
                ))}
              </tr>
            </THead>
            <TBody>
              {rows.map((row) => {
                const href = rowHref?.(row);
                return (
                  <TR key={rowKey(row)} className={cn(href && "cursor-pointer")} onClick={href ? () => router.push(href) : undefined}>
                    {columns.map((c) => (
                      <TD key={c.key} align={c.align} className={cn(dense && "py-2", c.className)}>
                        {c.cell(row)}
                      </TD>
                    ))}
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-muted">
        <span className="num">{total === 0 ? "0 results" : `${from}–${to} of ${total}`}</span>
        <div className="flex items-center gap-2">
          <Select value={String(pageSize)} onChange={(e) => setParams({ pageSize: e.target.value })} className="h-9 w-24 text-xs" aria-label="Rows per page">
            {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
          </Select>
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })} leftIcon={<ChevronLeft className="h-4 w-4" />}>Prev</Button>
          <span className="num px-1">Page {page} / {totalPages}</span>
          <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => setParams({ page: String(page + 1) })} rightIcon={<ChevronRight className="h-4 w-4" />}>Next</Button>
        </div>
      </div>
      <Link href="#" className="hidden" aria-hidden />
    </div>
  );
}

/** URL filter select bound to a search param. */
export function FilterSelect({ param, label, options, allLabel = "All" }: { param: string; label: string; options: { value: string; label: string }[]; allLabel?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const value = params.get(param) ?? "";
  return (
    <Select
      value={value}
      aria-label={label}
      className="h-10 w-44 text-[13px]"
      onChange={(e) => {
        const next = new URLSearchParams(params.toString());
        if (e.target.value) next.set(param, e.target.value); else next.delete(param);
        next.delete("page");
        router.push(`${pathname}?${next.toString()}`);
      }}
    >
      <option value="">{label}: {allLabel}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </Select>
  );
}
