import { baseUrl, getJSON, query, sendJSON, type RequestOptions } from './client';

// Mirrors server/internal/media. Keep the two in step.
export type MediaKind = 'video' | 'comic';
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
  actors?: ActorTag[];
  comic?: { pageCount: number };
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
export type MediaSort = 'title' | 'recent' | 'duration' | 'played';
export type ListOptions = {
  kind?: MediaKind;
  actor?: string;
  /** Part of a title or of an actor's name. */
  q?: string;
  sort?: MediaSort;
  limit?: number;
  after?: string;
};

export const listMedia = (o: ListOptions = {}, r?: RequestOptions) =>
  getJSON<MediaList>(
    `/api/media${query({ kind: o.kind, actor: o.actor, q: o.q, sort: o.sort, limit: o.limit, after: o.after })}`,
    r,
  );

export const getMedia = (id: string, r?: RequestOptions) => getJSON<Media>(`/api/media/${encodeURIComponent(id)}`, r);

export const streamUrl = (id: string) => `${baseUrl}/api/media/${encodeURIComponent(id)}/stream`;

export type Actor = {
  name: string;
  videoCount: number;
  durationMs: number;
  /** When their first video was added; missing from an older server. */
  addedAt?: string;
  /** The video whose thumbnail stands for them; missing until one has a thumbnail. */
  portrait?: { mediaId: string; version: string };
};

export const portraitUrl = (a: Actor) =>
  a.portrait &&
  `${baseUrl}/api/media/${encodeURIComponent(a.portrait.mediaId)}/thumbnail?v=${encodeURIComponent(a.portrait.version)}`;

export const listActors = (r?: RequestOptions) => getJSON<{ items: Actor[] }>('/api/actors', r);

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
