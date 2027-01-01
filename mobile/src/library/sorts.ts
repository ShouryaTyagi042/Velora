import type { MediaSort } from '@/api/media';
import type { SortOption } from '@/components/SortMenu';

// Which way each runs when chosen, and what each way is called. The server runs them the same way
// (title ascending, the rest descending) unless told `order`.
const ADDED = { asc: 'Oldest first', desc: 'Newest first' };
const PLAYED = { asc: 'Longest ago first', desc: 'Latest first' };
const TITLE = { asc: 'A to Z', desc: 'Z to A' };

export const VIDEO_SORTS: SortOption<MediaSort>[] = [
  { value: 'recent', label: 'Recently added', ways: ADDED, natural: 'desc' },
  { value: 'played', label: 'Recently watched', ways: PLAYED, natural: 'desc' },
  { value: 'title', label: 'Title', ways: TITLE },
  { value: 'duration', label: 'Length', ways: { asc: 'Shortest first', desc: 'Longest first' }, natural: 'desc' },
];

export const COMIC_SORTS: SortOption<MediaSort>[] = [
  { value: 'recent', label: 'Recently added', ways: ADDED, natural: 'desc' },
  { value: 'played', label: 'Recently read', ways: PLAYED, natural: 'desc' },
  { value: 'title', label: 'Title', ways: TITLE },
];

export const SAVED_SORT: SortOption<MediaSort> = {
  value: 'saved',
  label: 'Recently saved',
  ways: { asc: 'First saved first', desc: 'Last saved first' },
  natural: 'desc',
};
