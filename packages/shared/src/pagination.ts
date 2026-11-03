export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 200;

export interface PageQuery {
  page: number;
  pageSize: number;
  sort?: string;
  order?: "asc" | "desc";
  q?: string;
}

export interface Paginated<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function pageRange(q: Pick<PageQuery, "page" | "pageSize">): { from: number; to: number } {
  const from = (q.page - 1) * q.pageSize;
  return { from, to: from + q.pageSize - 1 };
}

export function paginated<T>(data: T[], total: number, q: Pick<PageQuery, "page" | "pageSize">): Paginated<T> {
  return { data, page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) };
}

/** Whitelist a sort column so user input can never reach the query builder unchecked. */
export function safeSort(sort: string | undefined, allowed: readonly string[], fallback: string): string {
  return sort && allowed.includes(sort) ? sort : fallback;
}
