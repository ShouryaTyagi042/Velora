import type { TextTab } from '@/components/TextTabs';

/** What Home shows: its own page, or one of the owner's own collections. */
export type HomeView = 'home' | 'favorites' | 'watch-later' | 'tags';

export const HOME_VIEWS: TextTab<HomeView>[] = [
  { value: 'home', label: 'For you' },
  { value: 'favorites', label: 'Favourites' },
  { value: 'watch-later', label: 'Watch later' },
  { value: 'tags', label: 'Tags' },
];
