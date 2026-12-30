import { useCallback, useRef } from 'react';

import { getShorts, type VideoShortItem } from '@/api/shorts';
import { useBinned } from '@/binned';
import { useAsync } from '@/hooks/useAsync';

const isVideo = (i: { kind: string }): i is VideoShortItem => i.kind === 'video';

/**
 * A random film clip for the top of Home. Asking the shorts feed without a seed makes the server
 * shuffle, so the first film in the page is a random one. shuffle() picks again, never the same
 * film twice in a row unless it's the only one. `pending` until it is known whether there is one.
 */
export function useFeatured() {
  const last = useRef<string | undefined>(undefined);
  const pick = useCallback(async (signal: AbortSignal) => {
    const films = (await getShorts({ limit: 20 }, { signal })).items.filter(isVideo);
    const next = films.find((f) => f.mediaId !== last.current) ?? films[0];
    if (next && !signal.aborted) last.current = next.mediaId;
    return next ?? null;
  }, []);
  const { ids: binned } = useBinned();
  const { state, refetch } = useAsync(pick, [binned.size]);
  const featured = state.data && !binned.has(state.data.mediaId) ? state.data : undefined;
  const pending = state.status === 'loading' && !featured && state.data !== null;
  return { featured, pending, shuffle: refetch };
}
