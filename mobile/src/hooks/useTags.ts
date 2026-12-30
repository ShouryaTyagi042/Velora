import { listTags } from '@/api/media';
import { useBinned } from '@/binned';

import { useAsync } from './useAsync';

/** Every tag in use, by name. */
export function useTags() {
  const binned = useBinned(); // the bin changes counts and covers
  const { state, refetch, refresh, refreshing } = useAsync(
    (signal) => listTags({ signal }),
    [binned.ids.size, binned.restores],
  );
  return { tags: state.data?.items, state, refetch, refresh, refreshing };
}
