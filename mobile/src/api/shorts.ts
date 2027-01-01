import type { ListKind } from './media';
import { baseUrl, getJSON, query, type RequestOptions } from './client';

/** Missing fields: no, or an older server. */
type Shared = { anime?: boolean; actors?: string[]; favorite?: boolean; watchLater?: boolean };

/** One of a film's clips, and where in the film it starts. */
export type Clip = { url: string; startMs: number; durationMs: number };

export type VideoShortItem = Shared & {
  kind: 'video';
  mediaId: string;
  title: string;
  version: string;
  thumbnailUrl: string;
  clipUrl: string;
  /** All of the film's clips, clipUrl among them, in the film's order. Older servers: missing. */
  clips?: Clip[];
  n: number;
  startMs: number;
  durationMs: number;
};

export type ComicShortItem = Shared & {
  kind: 'comic';
  mediaId: string;
  title: string;
  version: string;
  thumbnailUrl: string;
  startPage: number;
  pageCount: number;
  pageUrls: string[];
  /** The page each of pageUrls is: runs from the start, the middle and the end. Older servers: consecutive from startPage. */
  pages?: number[];
};

export type ShortItem = VideoShortItem | ComicShortItem;

/** The film's clips in the film's order, start to end. An older server: the one the feed picked, only. */
export function clipsFrom(item: VideoShortItem): Clip[] {
  const all = item.clips ?? [];
  return all.length > 0 ? all : [{ url: item.clipUrl, startMs: item.startMs, durationMs: item.durationMs }];
}
export type ShortsPage = { seed: string; items: ShortItem[]; nextCursor?: string };

export const getShorts = (o: { kind?: ListKind; seed?: string; cursor?: string; limit?: number }, r?: RequestOptions) =>
  getJSON<ShortsPage>(`/api/shorts${query({ kind: o.kind, seed: o.seed, cursor: o.cursor, limit: o.limit })}`, r);

/** One clip of each of a few of an actor's films, picked at random by the server. */
export type ActorClips = { name: string; clipUrls: string[] };

/** `kind` anime: of each series instead. */
export const getActorClips = (kind: ListKind, r?: RequestOptions) =>
  getJSON<{ items: ActorClips[] }>(`/api/shorts/actors${query({ kind })}`, r);

/**
 * A film's own clips, server-relative, the middle one first: it is the least like an opening. The
 * long-press montage stands in until they are cut.
 */
export function clipPaths(m: { id: string; version: string; count: number; montage: boolean }): string[] {
  const id = encodeURIComponent(m.id);
  const v = encodeURIComponent(m.version);
  if (m.count === 0) return m.montage ? [`/api/media/${id}/preview?v=${v}`] : [];
  const middle = Math.floor(m.count / 2);
  return Array.from({ length: m.count }, (_, i) => `/api/shorts/${id}/${(middle + i) % m.count}.mp4?v=${v}`);
}

/** The feed returns server-relative URLs. */
export const absolute = (path: string) => `${baseUrl}${path}`;
