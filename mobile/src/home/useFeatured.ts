import { useCallback, useRef, useState } from 'react';

import { getShorts, type VideoShortItem } from '@/api/shorts';
import { useBinned } from '@/binned';
import { useAsync } from '@/hooks/useAsync';

/** Where Home shows a film: across the top, and on the card further down. */
type Place = 'top' | 'card';

/** One clip of each film in the page, in the order the server shuffled them. */
async function randomFilms(kind: 'video' | 'anime', signal: AbortSignal): Promise<VideoShortItem[]> {
  const films = new Map<string, VideoShortItem>();
  for (const i of (await getShorts({ kind, limit: 50 }, { signal })).items)
    if (i.kind === 'video' && !films.has(i.mediaId)) films.set(i.mediaId, i);
  return [...films.values()];
}

/**
 * Two different films at random for Home, or episodes. Asking the shorts feed without a seed makes the server
 * shuffle. another() changes one of them and leaves the other alone; refetch() changes both.
 * `card` is missing when there is only one film, `pending` until it is known whether there is any.
 */
export function useFeatured(kind: 'video' | 'anime' = 'video') {
  const last = useRef<string | undefined>(undefined);
  const load = useCallback(
    async (signal: AbortSignal) => {
      const films = await randomFilms(kind, signal);
      // Not the same one at the top twice in a row.
      return films[0]?.mediaId === last.current ? [...films.slice(1), ...films.slice(0, 1)] : films;
    },
    [kind],
  );
  const { ids: binned } = useBinned();
  const { state, refetch } = useAsync(load, [kind]);
  // What was picked from this page of films; a new page starts over.
  const [picked, setPicked] = useState<{ from?: VideoShortItem[] } & Partial<Record<Place, string>>>({});

  const films = state.data?.filter((f) => !binned.has(f.mediaId)) ?? [];
  const pick = picked.from === state.data ? picked : {};
  const top = films.find((f) => f.mediaId === pick.top) ?? films.find((f) => f.mediaId !== pick.card) ?? films[0];
  const others = films.filter((f) => f !== top);
  const card = others.find((f) => f.mediaId === pick.card) ?? others[0];

  const another = (place: Place) => {
    const now = place === 'top' ? top : card;
    const at = films.indexOf(now);
    const next = [...films.slice(at + 1), ...films.slice(0, at)].find((f) => f !== top && f !== card);
    if (next) setPicked({ from: state.data, top: top?.mediaId, card: card?.mediaId, [place]: next.mediaId });
  };
  return {
    top,
    card,
    pending: state.status === 'loading' && !state.data,
    another,
    refetch: () => {
      last.current = top?.mediaId;
      refetch();
    },
  };
}
