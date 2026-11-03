/**
 * Date helpers. Storage is UTC (timestamptz); display is Africa/Tunis.
 */
import { TZDate } from "@date-fns/tz";
import { differenceInCalendarDays, format, isSaturday, isSunday, isValid, parseISO } from "date-fns";

export const APP_TIMEZONE = "Africa/Tunis";

export function toTunis(date: Date | string): TZDate {
  const d = typeof date === "string" ? parseISO(date) : date;
  return new TZDate(d, APP_TIMEZONE);
}

export function formatTunis(date: Date | string | null | undefined, pattern = "dd/MM/yyyy HH:mm"): string {
  if (!date) return "";
  const d = toTunis(date);
  return isValid(d) ? format(d, pattern) : "";
}

export function formatTunisDate(date: Date | string | null | undefined): string {
  return formatTunis(date, "dd/MM/yyyy");
}

/** Start of a calendar day in Tunis, returned as a UTC ISO string. */
export function tunisDayStartUtc(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  // TZDate#toISOString keeps the zone offset; convert through a plain Date for a UTC "Z" string.
  return new Date(new TZDate(y, m - 1, d, 0, 0, 0, APP_TIMEZONE).getTime()).toISOString();
}

/** Exclusive end of a calendar day in Tunis (= next day 00:00), as UTC ISO string. */
export function tunisDayEndUtc(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  return new Date(new TZDate(y, m - 1, d + 1, 0, 0, 0, APP_TIMEZONE).getTime()).toISOString();
}

/**
 * Number of rental days between two instants. Rental periods are billed per
 * started calendar day in Tunis time: a pickup on the 3rd and return on the 5th is 3 days.
 */
export function rentalDays(start: Date | string, end: Date | string): number {
  const s = toTunis(start);
  const e = toTunis(end);
  if (!isValid(s) || !isValid(e)) throw new RangeError("invalid rental period");
  if (e.getTime() <= s.getTime()) throw new RangeError("rental end must be after start");
  const days = differenceInCalendarDays(e, s);
  // If the end falls exactly at midnight, the last calendar day is not used.
  const endsAtMidnight = e.getHours() === 0 && e.getMinutes() === 0 && e.getSeconds() === 0;
  return Math.max(1, endsAtMidnight ? days : days + 1);
}

export function isWeekendInTunis(date: Date | string): boolean {
  const d = toTunis(date);
  return isSaturday(d) || isSunday(d);
}

/** True when the two half-open intervals [aStart, aEnd) and [bStart, bEnd) overlap. */
export function intervalsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function nowIso(): string {
  return new Date().toISOString();
}
