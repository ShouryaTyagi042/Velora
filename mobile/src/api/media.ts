import { baseUrl, getJSON, query, sendJSON, type RequestOptions } from './client';

// Mirrors server/internal/media. Keep the two in step.
export type MediaKind = 'video' | 'comic';
/** What a list can be narrowed to. Anime are videos in every other way, and `video` leaves them out. */
export type ListKind = MediaKind | 'anime' | 'video,anime';
export type ActorSource = 'folder' | 'manual';
export type ActorTag = { name: string; source: ActorSource };

export type Media = {
  id: string;
  title: string;
  kind: MediaKind;
  mimeType?: string;
  sizeBytes: number;
  modTime: string; // RFC 3339
  addedAt: string; // RFC 3339
  /** From the anime folder: `actors` are then the series it belongs to. */
  anime?: boolean;
  actors?: ActorTag[];
  comic?: { pageCount: number };
  /** The user’s own categories, by name. */
  tags?: string[];
  favorite?: boolean;
  watchLater?: boolean;
  video?: VideoMeta;
  /** ffprobe couldn't read this file (corrupt or an unsupported container). */
  unreadable?: boolean;
  /** The signed-in user's progress, when started. */
  progress?: Progress;
  /** When it was moved to the bin; only set on items from listBin. */
  binnedAt?: string;
  /** Changes when the source file changes; goes in ?v= so image URLs cache forever. */
  version: string;
};

export type VideoMeta = {
  durationMs: number;
  width: number;
  height: number;
  codec: string;
  fps: number;
  hasThumbnail: boolean;
  hasPreview: boolean;
  /** Shorts cut from it, numbered from 0; missing from an older server. */
  clipCount?: number;
  /** Seek-bar thumbnails; missing until generated. */
  storyboard?: Storyboard;
};

/** One sheet of frames, left to right, top to bottom: tile i covers i to i+1 intervals. */
export type Storyboard = {
  intervalMs: number;
  count: number;
  columns: number;
  rows: number;
  tileWidth: number;
  tileHeight: number;
};

/** `total` counts every page and comes with the first one only. */
export type MediaList = { items: Media[]; nextCursor?: string; total?: number };
export type MediaSort = 'title' | 'recent' | 'duration' | 'played' | 'saved' | 'random';
/** asc: A to Z, oldest, shortest, longest ago first. Unset: the sort's own, A to Z for titles and newest first for the rest. */
export type SortOrder = 'asc' | 'desc';
export type ListOptions = {
  kind?: ListKind;
  /** Or a series. */
  actor?: string;
  tag?: string;
  /** Only what is on it. Sort `saved` (last put on it first) needs one. */
  list?: 'favorites' | 'watch-later';
  /** Part of a title, of an actor's name or of a tag. */
  q?: string;
  sort?: MediaSort;
  order?: SortOrder;
  limit?: number;
  after?: string;
};

export const listMedia = (o: ListOptions = {}, r?: RequestOptions) =>
  getJSON<MediaList>(
    `/api/media${query({ kind: o.kind, actor: o.actor, tag: o.tag, list: o.list, q: o.q, sort: o.sort, order: o.order, limit: o.limit, after: o.after })}`,
    r,
  );

export const getMedia = (id: string, r?: RequestOptions) => getJSON<Media>(`/api/media/${encodeURIComponent(id)}`, r);

export const streamUrl = (id: string) => `${baseUrl}/api/media/${encodeURIComponent(id)}/stream`;

/** Someone in videos, or an anime series: the server keeps both the same way. */
export type Actor = {
  /** Set here, by which list it came from. */
  series?: boolean;
  name: string;
  videoCount: number;
  durationMs: number;
  /** When their first video was added; missing from an older server. */
  addedAt?: string;
  /** The video whose thumbnail stands for them; missing until one has a thumbnail. */
  portrait?: Picture;
  /** The video whose thumbnail is still their picture, when `portrait` was chosen only to play on their page. */
  picture?: Picture;
  /** The user chose `portrait`, rather than the server. */
  portraitChosen?: boolean;
  /** A frame of a video the user chose as their picture. `portrait` then only says whose clips play. */
  faceVersion?: string;
};

/** An item whose thumbnail stands for something else. */
export type Picture = { mediaId: string; version: string };

const pictureUrl = (p: Picture) =>
  `${baseUrl}/api/media/${encodeURIComponent(p.mediaId)}/thumbnail?v=${encodeURIComponent(p.version)}`;

const facePath = (name: string) => `/api/actors/${encodeURIComponent(name)}/face`;

export const portraitUrl = (a: Actor) => {
  if (a.faceVersion) return `${baseUrl}${facePath(a.name)}?v=${encodeURIComponent(a.faceVersion)}`;
  const from = a.picture ?? a.portrait;
  return from && pictureUrl(from);
};

/** Makes the frame at a position of a video the picture of an actor in it, everywhere. */
export const setFace = (name: string, mediaId: string, positionMs: number) =>
  sendJSON<void>('PUT', facePath(name), { mediaId, positionMs });

/** Back to the thumbnail of their video. */
export const clearFace = (name: string) => sendJSON<void>('DELETE', facePath(name));

const portraitPath = (name: string) => `/api/actors/${encodeURIComponent(name)}/portrait`;

/** Makes a video play on the page of an actor in it, and its thumbnail their picture. */
export const setPortrait = (name: string, mediaId: string) => sendJSON<void>('PUT', portraitPath(name), { mediaId });

/** Makes a video play on the page of an actor in it. Their picture stays as it is. */
export const setCoverVideo = (name: string, mediaId: string) =>
  sendJSON<void>('PUT', portraitPath(name), { mediaId, keepPicture: true });

/** Lets the server choose again. */
export const clearPortrait = (name: string) => sendJSON<void>('DELETE', portraitPath(name));

/** `cover`: the video the user chose for it, or the newest item with the tag that has a picture. */
export type Tag = { name: string; count: number; cover?: Picture; coverChosen?: boolean };

const coverPath = (name: string) => `/api/tags/${encodeURIComponent(name)}/cover`;

/** Makes a video stand for a tag it has. */
export const setTagCover = (name: string, mediaId: string) => sendJSON<void>('PUT', coverPath(name), { mediaId });

/** Back to the newest item. */
export const clearTagCover = (name: string) => sendJSON<void>('DELETE', coverPath(name));

export const tagCoverUrl = (t: Tag) => t.cover && pictureUrl(t.cover);

export const listTags = (r?: RequestOptions) => getJSON<{ items: Tag[] }>('/api/tags', r);

/** Joins an existing tag of that name in any case. Idempotent. */
export const addTag = (id: string, name: string) =>
  sendJSON<Media>('POST', `/api/media/${encodeURIComponent(id)}/tags`, { name });

export const removeTag = (id: string, name: string) =>
  sendJSON<void>('DELETE', `/api/media/${encodeURIComponent(id)}/tags/${encodeURIComponent(name)}`);

/** The two lists something can be put on, as its fields are called. */
export type Mark = 'favorite' | 'watchLater';

/** Use setMark from '@/marks', which also tells every open screen. */
export const setSaved = (id: string, mark: Mark, on: boolean) =>
  sendJSON<void>(
    on ? 'PUT' : 'DELETE',
    `/api/media/${encodeURIComponent(id)}/${mark === 'favorite' ? 'favorite' : 'watch-later'}`,
  );

export const listActors = (r?: RequestOptions) => getJSON<{ items: Actor[] }>('/api/actors', r);

export const listSeries = async (r?: RequestOptions): Promise<{ items: Actor[] }> => {
  const { items } = await getJSON<{ items: Actor[] }>('/api/actors?kind=anime', r);
  return { items: items.map((a) => ({ ...a, series: true })) };
};

/** Links a manual actor; idempotent. Returns the updated media. */
export const addActor = (id: string, name: string) =>
  sendJSON<Media>('POST', `/api/media/${encodeURIComponent(id)}/actors`, { name });

/** Unlinks a manual actor. Folder actors answer 409. */
export const removeActor = (id: string, name: string) =>
  sendJSON<void>('DELETE', `/api/media/${encodeURIComponent(id)}/actors/${encodeURIComponent(name)}`);

export type ComicPages = { pageCount: number; version: string };

export const getPages = (id: string, r?: RequestOptions) =>
  getJSON<ComicPages>(`/api/media/${encodeURIComponent(id)}/pages`, r);

/** Page n (1-based). The version makes the URL immutable, so each page downloads once. */
export const pageUrl = (id: string, n: number, version: string) =>
  `${baseUrl}/api/media/${encodeURIComponent(id)}/pages/${n}?v=${encodeURIComponent(version)}`;

/** The poster image, or undefined while a video's extraction hasn't produced one yet. */
export const thumbnailUrl = (m: Media) =>
  m.kind === 'video' && !m.video?.hasThumbnail
    ? undefined
    : `${baseUrl}/api/${m.binnedAt ? 'bin' : 'media'}/${encodeURIComponent(m.id)}/thumbnail?v=${encodeURIComponent(m.version)}`;

export const storyboardUrl = (m: Media) =>
  `${baseUrl}/api/media/${encodeURIComponent(m.id)}/storyboard?v=${encodeURIComponent(m.version)}`;

/** Hides a video everywhere but the bin. Nothing on disk changes. */
export const moveToBin = (id: string) => sendJSON<void>('POST', `/api/media/${encodeURIComponent(id)}/bin`);

export const listBin = (r?: RequestOptions) => getJSON<MediaList>('/api/bin', r);

export const restoreFromBin = (id: string) => sendJSON<void>('POST', `/api/bin/${encodeURIComponent(id)}/restore`);

export type BinDeleteResult = { deleted: string[]; failed: { id: string; message: string }[] };

const DELETE_BATCH = 1000; // the server's limit per request

/** Deletes binned videos' files from the server. There is no way back. */
export async function deleteForever(ids: string[]): Promise<BinDeleteResult> {
  const all: BinDeleteResult = { deleted: [], failed: [] };
  for (let i = 0; i < ids.length; i += DELETE_BATCH) {
    const r = await sendJSON<BinDeleteResult>('POST', '/api/bin/delete', { ids: ids.slice(i, i + DELETE_BATCH) });
    all.deleted.push(...r.deleted);
    all.failed.push(...r.failed);
  }
  return all;
}

export type Progress = {
  positionMs?: number;
  durationMs?: number;
  page?: number;
  pageCount?: number;
  completed: boolean;
  updatedAt: string;
};

export type ProgressUpdate =
  { positionMs: number; durationMs: number; clientTs: string } | { page: number; pageCount: number; clientTs: string };

export const putProgress = (id: string, body: ProgressUpdate) =>
  sendJSON<Progress>('PUT', `/api/media/${encodeURIComponent(id)}/progress`, body);

export type ContinueRows = { watching: Media[]; reading: Media[] };

export const getContinue = (r?: RequestOptions) => getJSON<ContinueRows>('/api/continue', r);
