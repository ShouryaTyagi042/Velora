import type { MediaSort } from '@/api/media';
import type { SortOption } from '@/components/SortMenu';

export const VIDEO_SORTS: SortOption<MediaSort>[] = [
  { value: 'recent', label: 'Recently added' },
  { value: 'played', label: 'Recently watched' },
  { value: 'title', label: 'Title' },
  { value: 'duration', label: 'Longest first' },
];

export const COMIC_SORTS: SortOption<MediaSort>[] = [
  { value: 'recent', label: 'Recently added' },
  { value: 'played', label: 'Recently read' },
  { value: 'title', label: 'Title' },
];
