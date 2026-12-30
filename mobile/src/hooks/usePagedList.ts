import { useCallback, useState } from 'react';

import { listMedia, type ListOptions, type Media } from '@/api/media';
import { useBinned } from '@/binned';
import { useMarks } from '@/marks';

import { useAsync } from './useAsync';

type More = { items: Media[]; cursor?: string; loading: boolean; error?: Error; forKey: string };

/**
 * A list fetched a page at a time with the server's keyset cursor. The first page goes through
 * useAsync (abort, refetch, keep-old-data); later pages append. Changing the options starts over.
 */
export function usePagedList(opts: Omit<ListOptions, 'after'>) {
  const binned = useBinned();
  const marks = useMarks();
  // Moved to the bin or taken off the list since it was loaded.
  const gone = (m: Media) =>
    binned.ids.has(m.id) ||
    (!!opts.list && marks.get(m.id)?.[opts.list === 'favorites' ? 'favorite' : 'watchLater'] === false);
  const key = JSON.stringify([opts, binned.restores]);
  const first = useAsync((signal) => listMedia(opts, { signal }), [key]);
  const [more, setMore] = useState<More>({ items: [], loading: false, forKey: '' });

  // Pages fetched for older options or an older first page don't count.
  const firstData = first.state.data;
  const current = more.forKey === key + (firstData?.nextCursor ?? '') ? more : undefined;
  const items = firstData ? [...firstData.items, ...(current?.items ?? [])].filter((m) => !gone(m)) : undefined;
  const hidden = firstData ? firstData.items.length + (current?.items.length ?? 0) - (items?.length ?? 0) : 0;
  const cursor = current ? current.cursor : firstData?.nextCursor;

  const loadMore = useCallback(async () => {
    if (!cursor || current?.loading || !firstData) return;
    const forKey = key + (firstData.nextCursor ?? '');
    setMore((m) => ({ ...(m.forKey === forKey ? m : { items: [] }), loading: true, error: undefined, forKey, cursor }));
    try {
      const page = await listMedia({ ...opts, after: cursor });
      setMore((m) =>
        m.forKey === forKey
          ? { items: [...m.items, ...page.items], cursor: page.nextCursor, loading: false, forKey }
          : m,
      );
    } catch (e) {
      setMore((m) =>
        m.forKey === forKey ? { ...m, loading: false, error: e instanceof Error ? e : new Error(String(e)) } : m,
      );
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
