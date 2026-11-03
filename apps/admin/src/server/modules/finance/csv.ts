/**
 * RFC 4180 CSV serialisation for finance exports. Pure module (unit-tested).
 * - Fields containing the delimiter, quotes, CR or LF are quoted; quotes are doubled.
 * - null/undefined → empty field; numbers/booleans → String(); Dates → ISO.
 * - Rows end with CRLF. A UTF-8 BOM is prepended by default so Excel opens accents correctly.
 */
export interface CsvColumn<T> {
  header: string;
  value: (row: T) => unknown;
}

export interface CsvOptions {
  delimiter?: string;
  bom?: boolean;
}

export function csvField(value: unknown, delimiter = ","): string {
  if (value === null || value === undefined) return "";
  let s: string;
  if (value instanceof Date) s = value.toISOString();
  else if (typeof value === "object") s = JSON.stringify(value);
  else s = String(value);
  if (s.includes(delimiter) || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function toCsv<T>(columns: CsvColumn<T>[], rows: T[], opts: CsvOptions = {}): string {
  const d = opts.delimiter ?? ",";
  const lines = [columns.map((c) => csvField(c.header, d)).join(d)];
  for (const row of rows) lines.push(columns.map((c) => csvField(c.value(row), d)).join(d));
  return (opts.bom === false ? "" : "﻿") + lines.join("\r\n") + "\r\n";
}

/** Columns straight from object keys (in the order of the first row). */
export function columnsFromKeys<T extends Record<string, unknown>>(rows: T[], headers?: Partial<Record<keyof T, string>>): CsvColumn<T>[] {
  const keys = rows[0] ? (Object.keys(rows[0]) as (keyof T)[]) : [];
  return keys.map((k) => ({ header: headers?.[k] ?? String(k), value: (r: T) => r[k] }));
}

export function csvFilename(name: string, from?: string, to?: string): string {
  const safe = name.replace(/[^a-z0-9-]+/gi, "-").toLowerCase();
  return `${safe}${from ? `_${from}` : ""}${to ? `_${to}` : ""}.csv`;
}
