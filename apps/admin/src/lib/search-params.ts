import { pageQuery, type PageQueryOutput } from "@wiievent/validation";

export type SearchParams = Record<string, string | string[] | undefined>;

/** Parse list-page search params (page, pageSize, sort, order, q) with the shared Zod schema. */
export function parsePage(sp: SearchParams, defaults?: Partial<PageQueryOutput>): PageQueryOutput {
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") flat[k] = v;
  const parsed = pageQuery.safeParse(flat);
  const base = parsed.success ? parsed.data : pageQuery.parse({});
  return { ...base, ...(defaults && !flat.sort ? { sort: defaults.sort ?? base.sort } : {}), ...(defaults && !flat.order ? { order: defaults.order ?? base.order } : {}) };
}

export function str(sp: SearchParams, key: string): string | undefined {
  const v = sp[key];
  return typeof v === "string" && v !== "" ? v : undefined;
}
