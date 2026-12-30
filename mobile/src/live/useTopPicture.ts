import { useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import type { Media } from '@/api/media';

import { useLive } from './Live';

/**
 * The picture at the top of a page that is one long grid: it plays until half of it has scrolled
 * away, then the grid's cards do. `hold`: something is open over the page.
 */
export function useTopPicture(film: Media | undefined, hold: boolean) {
  const live = useLive();
  const height = useRef(0);
  const [atTop, setAtTop] = useState(true);
  const first = !!film && atTop;
  return {
    /** To play over the picture now. */
    playing: first && live?.playing && !hold ? film : undefined,
    onLayout: (e: LayoutChangeEvent) => void (height.current = e.nativeEvent.layout.height),
    /** For the grid. */
    still: first,
    onScrolled: (y: number) => setAtTop(y < height.current / 2),
    /** The grid was replaced by another, which starts from the top. */
    toTop: () => setAtTop(true),
  };
}
