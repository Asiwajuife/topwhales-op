export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

/** Cursor pagination on an `id`-tiebreaker orderBy. `findMany` must already carry the desired `orderBy`. */
export async function paginateByCursor<T extends { id: string }>(
  findMany: (args: { take: number; cursor?: { id: string }; skip?: number }) => Promise<T[]>,
  cursor: string | undefined,
  take: number,
): Promise<CursorPage<T>> {
  const rows = await findMany({ take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
  const hasMore = rows.length > take;
  const items = hasMore ? rows.slice(0, take) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
}

export function clampLimit(limit: string | undefined, fallback = 20, max = 50): number {
  const parsed = Number(limit);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
}
