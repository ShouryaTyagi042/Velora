import { listActors } from '@/api/media';
import { useBinned } from '@/binned';

import { useAsync } from './useAsync';
import { useRefetchOnReturn } from './useRefetchOnReturn';

/** Everyone in the library with their picture: one request for a whole screen, however many cards. */
export function useActors() {
  const binned = useBinned(); // the bin changes counts, and can take away a portrait
  const { state, refetch } = useAsync((signal) => listActors({ signal }), [binned.ids.size, binned.restores]);
  useRefetchOnReturn(refetch); // a picture may have been chosen in the player
  return { actors: state.data?.items, state, refetch };
}
