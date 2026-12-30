import { getActorClips } from '@/api/shorts';
import { useBinned } from '@/binned';

import { useAsync } from './useAsync';

/** How many actors play at once, the front ones: each clip is a native player, and a phone has few. */
export const MAX_LIVE = 3;

/**
 * A few clips of each actor by name, picked anew on every load. Asked for apart from the rest of
 * the page, which doesn't wait for it: without it (none cut yet, an older server) portraits stay still.
 */
export function useActorClips() {
  const binned = useBinned();
  const { state, refetch } = useAsync(
    async (signal) => new Map((await getActorClips({ signal })).items.map((a) => [a.name, a.clipUrls])),
    [binned.ids.size, binned.restores],
  );
  return { clips: state.data, refetch };
}
