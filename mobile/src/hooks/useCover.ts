import { getMedia, type Picture } from '@/api/media';
import { hasClips } from '@/components/MediaLoop';

import { useAsync } from './useAsync';

/** The item a cover is `from`, and the same as `film` when it has something to play: clips, or a comic's pages. */
export function useCover(cover?: Picture) {
  const id = cover?.mediaId;
  const { state } = useAsync(async (signal) => (id ? getMedia(id, { signal }) : undefined), [id, cover?.version]);
  const from = state.data?.id === id ? state.data : undefined;
  const plays = !!from && (hasClips(from) || (from.comic?.pageCount ?? 0) > 1);
  return { from, film: plays ? from : undefined };
}
