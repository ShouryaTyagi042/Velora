import { useCallback, useState } from 'react';

import { listMedia, type ListOptions, type Media, type MediaList } from '@/api/media';
import { useBinned } from '@/binned';
import { useMarks } from '@/marks';

import { useAsync } from './useAsync';

type More = { items: Media[]; cursor?: string; loading: boolean; error?: Error; forKey: string; forFirst?: First };

type First = MediaList & { forKey: string };

/** The server's largest page. */
const MAX_LIMIT = 200;

/**
 * A list fetched a page at a time with the server's keyset cursor. The first page goes through
 * useAsync (abort, refetch, keep-old-data); later pages append. Changing the options starts over.
 * A refetch (back from the player, a pull) reloads as many rows as were loaded, so the list
 * doesn't shrink back to one page under the user's scroll position.
 */
export function usePagedList(opts: Omit<ListOptions, 'after'>) {
  const binned = useBinned();
  const marks = useMarks();
  // Moved to the bin or taken off the list since it was loaded.
  const gone = (m: Media) =>
    binned.ids.has(m.id) ||
    (!!opts.list && marks.get(m.id)?.[opts.list === 'favorites' ? 'favorite' : 'watchLater'] === false);
  const key = JSON.stringify([opts, binned.restores]);
  const [more, setMore] = useState<More>({ items: [], loading: false, forKey: '' });
  const first = useAsync(
    async (signal): Promise<First> => {
      // Read when the fetch starts: what is on screen for these same options.
      const shown = firstData?.forKey === key ? firstData.items.length + (current?.items.length ?? 0) : 0;
      const page = await listMedia(opts, { signal });
      const items = [...page.items];
      let next = page.nextCursor;
      while (next && items.length < shown) {
        const rest = await listMedia(
          { ...opts, after: next, limit: Math.min(MAX_LIMIT, shown - items.length) },
          { signal },
        );
        items.push(...rest.items);
        next = rest.nextCursor;
      }
      return { ...page, items, nextCursor: next, forKey: key };
    },
    [key],
  );

  // Pages fetched for older options or an older first page don't count.
  const firstData = first.state.data;
  const current = more.forKey === key && more.forFirst === firstData ? more : undefined;
  const items = firstData ? [...firstData.items, ...(current?.items ?? [])].filter((m) => !gone(m)) : undefined;
  const hidden = firstData ? firstData.items.length + (current?.items.length ?? 0) - (items?.length ?? 0) : 0;
  const cursor = current ? current.cursor : firstData?.nextCursor;

  const loadMore = useCallback(async () => {
    if (!cursor || current?.loading || !firstData) return;
    const forKey = key;
    const forFirst = firstData;
    const mine = (m: More) => m.forKey === forKey && m.forFirst === forFirst;
    setMore((m) => ({ ...(mine(m) ? m : { items: [] }), loading: true, error: undefined, forKey, forFirst, cursor }));
    try {
      const page = await listMedia({ ...opts, after: cursor });
      setMore((m) =>
        mine(m) ? { items: [...m.items, ...page.items], cursor: page.nextCursor, loading: false, forKey, forFirst } : m,
      );
    } catch (e) {
      setMore((m) => (mine(m) ? { ...m, loading: false, error: e instanceof Error ? e : new Error(String(e)) } : m));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, current?.loading, firstData, key]);

  return {
    state: first.state,
    items,
    /** Of all pages. */
    total: firstData?.total === undefined ? undefined : firstData.total - hidden,
    hasMore: !!cursor,
    loadingMore: !!current?.loading,
    moreError: current?.error,
    loadMore,
    refetch: first.refetch,
    refresh: first.refresh,
    refreshing: first.refreshing,
  };
}
