import { formatMoney, type MoneyInput } from "@wiievent/shared/money";
import { formatTunis, formatTunisDate } from "@wiievent/shared/dates";
import { humanize } from "@wiievent/shared/enums";

export function money(value: MoneyInput | null | undefined, currency = "TND"): string {
  if (value === null || value === undefined || value === "") return "—";
  return formatMoney(value, currency);
}

export function compactMoney(value: MoneyInput | null | undefined, currency = "TND"): string {
  if (value === null || value === undefined) return "—";
  const n = Number(value);
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} M ${currency}`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)} k ${currency}`;
  return formatMoney(n, currency);
}

export const dateTime = (v: string | Date | null | undefined) => (v ? formatTunis(v) : "—");
export const date = (v: string | Date | null | undefined) => (v ? formatTunisDate(v) : "—");
export const label = (v: string | null | undefined) => (v ? humanize(v) : "—");

export function percent(v: number | string | null | undefined, digits = 1): string {
  if (v === null || v === undefined || v === "") return "—";
  return `${Number(v).toFixed(digits)} %`;
}

export function relative(v: string | Date | null | undefined): string {
  if (!v) return "—";
  const d = typeof v === "string" ? new Date(v) : v;
  const diff = (d.getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < 60) return rtf.format(Math.round(diff), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return formatTunisDate(d);
}

export function pluralize(n: number, one: string, many = one + "s"): string {
  return `${n} ${n === 1 ? one : many}`;
}
