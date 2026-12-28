import { Image } from 'expo-image';
import { useEffect } from 'react';

/** Prefetches the next `ahead` URLs after `index` into expo-image's disk cache. */
export function usePreload(urls: readonly string[], index: number, ahead = 2) {
  useEffect(() => {
    const next = urls.slice(index + 1, index + 1 + ahead);
    if (next.length) Image.prefetch(next, 'disk').catch(() => {});
  }, [urls, index, ahead]);
}
