export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface CursorPaginateOptions {
  cursor?: string;
  pageSize?: number;
}

interface FindManyArgs {
  take: number;
  cursor?: { id: string };
  skip?: number;
}

/**
 * Paginates a Prisma findMany query by an opaque `id` cursor, using the
 * over-fetch-by-one trick to detect whether another page exists without a
 * separate count query. The caller's orderBy must include `id` as a
 * secondary sort key so ties on the primary sort field paginate
 * deterministically (no skipped or duplicated rows across pages).
 */
export async function paginateByCursor<T extends { id: string }>(
  findMany: (args: FindManyArgs) => Promise<T[]>,
  options: CursorPaginateOptions = {},
): Promise<CursorPage<T>> {
  const take = options.pageSize ?? 20;
  const items = await findMany({
    take: take + 1,
    ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
  });
  const hasMore = items.length > take;
  const page = hasMore ? items.slice(0, take) : items;
  return { items: page, nextCursor: hasMore ? page[page.length - 1].id : null };
}
