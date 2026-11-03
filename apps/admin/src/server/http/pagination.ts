import { pageRange, paginated, safeSort, type PageQuery, type Paginated } from "@wiievent/shared/pagination";

export { pageRange, paginated, safeSort, type PageQuery, type Paginated };

/**
 * Apply pagination + sorting to a PostgREST query builder.
 * The builder must have been created with `{ count: "exact" }`.
 */
export function applyPage<T extends { range: (from: number, to: number) => T; order: (col: string, opts: { ascending: boolean; nullsFirst?: boolean }) => T }>(
  q: T, page: Pick<PageQuery, "page" | "pageSize" | "sort" | "order">, allowedSorts: readonly string[], defaultSort: string,
): T {
  const { from, to } = pageRange(page);
  const sort = safeSort(page.sort, allowedSorts, defaultSort);
  return q.order(sort, { ascending: page.order === "asc", nullsFirst: false }).range(from, to);
}
