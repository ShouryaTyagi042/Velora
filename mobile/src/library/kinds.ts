import type { ListKind, Media } from '@/api/media';

/** What videos are filed under: who is in them, or for anime the series they belong to. */
export type Filing = 'actor' | 'series';

export const filingOf = (m: { anime?: boolean }): Filing => (m.anime ? 'series' : 'actor');

/** What to call things on either side. All else about them is the same. */
export const WORDS = {
  actor: { kind: 'video', one: 'actor', title: 'Actors', video: 'video', folder: 'movies/<actor>/' },
  series: { kind: 'anime', one: 'series', title: 'Anime', video: 'episode', folder: 'anime/<series>/' },
} as const satisfies Record<Filing, { kind: ListKind; one: string; title: string; video: string; folder: string }>;

/** Which part of a mixed list an item belongs to. */
export const listKindOf = (m: Media): ListKind => (m.anime ? 'anime' : m.kind);
