import { baseUrl, getJSON, query, type RequestOptions } from './client';

export type VideoShortItem = {
  kind: 'video';
  mediaId: string;
  title: string;
  version: string;
  thumbnailUrl: string;
  clipUrl: string;
  n: number;
  startMs: number;
  durationMs: number;
};

export type ComicShortItem = {
  kind: 'comic';
  mediaId: string;
  title: string;
  version: string;
  thumbnailUrl: string;
  startPage: number;
  pageCount: number;
  pageUrls: string[];
};

export type ShortItem = VideoShortItem | ComicShortItem;
export type ShortsPage = { seed: string; items: ShortItem[]; nextCursor?: string };

export const getShorts = (o: { seed?: string; cursor?: string; limit?: number }, r?: RequestOptions) =>
  getJSON<ShortsPage>(`/api/shorts${query({ seed: o.seed, cursor: o.cursor, limit: o.limit })}`, r);

/** One clip of each of a few of an actor's films, picked at random by the server. */
export type ActorClips = { name: string; clipUrls: string[] };

export const getActorClips = (r?: RequestOptions) => getJSON<{ items: ActorClips[] }>('/api/shorts/actors', r);

/** The feed returns server-relative URLs. */
export const absolute = (path: string) => `${baseUrl}${path}`;
