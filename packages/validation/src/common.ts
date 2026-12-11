import { z } from "zod";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "@wiievent/shared/pagination";

export const uuid = z.uuid();
export const isoDateTime = z.iso.datetime({ offset: true });
export const isoDate = z.iso.date();
export const email = z.email().max(254);
export const phone = z.string().trim().min(6).max(32).regex(/^[+0-9 ()./-]+$/, "Invalid phone number");
export const nonEmpty = z.string().trim().min(1);
export const shortText = z.string().trim().max(200);
export const longText = z.string().trim().max(20_000);
export const currencyCode = z.string().length(3).toUpperCase().default("TND");
export const slug = z.string().trim().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, digits and hyphens");

/** Decimal string such as "1250.500". Accepts numbers and normalises them to strings. */
export const money = z
  .union([z.string(), z.number()])
  .transform((v) => (typeof v === "number" ? v.toString() : v.trim()))
  .pipe(z.string().regex(/^-?\d{1,12}(\.\d{1,6})?$/, "Invalid amount"));
export const moneyNonNegative = money.refine((v) => !v.startsWith("-"), "Amount cannot be negative");
export const percent = z.coerce.number().min(0).max(100);
export const positiveInt = z.coerce.number().int().positive();
export const nonNegativeInt = z.coerce.number().int().min(0);

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  sort: z.string().trim().max(60).optional(),
  order: z.enum(["asc", "desc"]).default("desc"),
  q: z.string().trim().max(120).optional(),
});
export type PageQueryInput = z.input<typeof pageQuery>;
export type PageQueryOutput = z.output<typeof pageQuery>;

export const dateRangeQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const period = z
  .object({ startsAt: isoDateTime, endsAt: isoDateTime })
  .refine((p) => new Date(p.endsAt) > new Date(p.startsAt), { message: "endsAt must be after startsAt", path: ["endsAt"] });

export const idParam = z.object({ id: uuid });

export const address = z.object({
  label: shortText.optional(),
  line1: nonEmpty.max(200),
  line2: z.string().trim().max(200).optional(),
  city: nonEmpty.max(100),
  region: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().length(2).toUpperCase().default("TN"),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  isDefault: z.boolean().default(false),
});

export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown().nullable() }),
});

export function paginatedSchema<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    data: z.array(item),
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
    totalPages: z.number(),
  });
}

export function envelope<T extends z.ZodTypeAny>(data: T) {
  return z.object({ data });
}

/**
 * PATCH body from a create schema: every field optional and NO defaults. Zod 4 keeps `.default()` under
 * `.partial()`, so a plain `create.partial()` writes the default of every field the client did not send
 * (a notes-only edit reset VAT, discounts, flags). Absent here means "leave unchanged".
 */
export function patchOf<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  const shape = Object.fromEntries(Object.entries(schema.shape).map(([k, v]) => [k, v instanceof z.ZodDefault ? v.unwrap() : v])) as {
    [K in keyof T]: T[K] extends z.ZodDefault<infer I> ? I : T[K];
  };
  return z.object(shape).partial();
}
