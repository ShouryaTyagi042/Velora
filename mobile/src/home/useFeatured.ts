import { useCallback, useRef } from 'react';

import { getShorts, type VideoShortItem } from '@/api/shorts';
import { useAsync } from '@/hooks/useAsync';

const isVideo = (i: { kind: string }): i is VideoShortItem => i.kind === 'video';

/**
 * A random film clip for the top of Home. Asking the shorts feed without a seed makes the server
 * shuffle, so the first film in the page is a random one. shuffle() picks again, never the same
 * film twice in a row unless it's the only one. Undefined until clips exist.
 */
export function useFeatured() {
  const last = useRef<string | undefined>(undefined);
  const pick = useCallback(async (signal: AbortSignal) => {
    const films = (await getShorts({ limit: 20 }, { signal })).items.filter(isVideo);
    const next = films.find((f) => f.mediaId !== last.current) ?? films[0];
    if (next && !signal.aborted) last.current = next.mediaId;
    return next;
  }, []);
  const { state, refetch } = useAsync(pick, []);
  return { featured: state.data, shuffle: refetch };
}
