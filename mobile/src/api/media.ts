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
};

export type MediaList = { items: Media[]; nextCursor?: string };
export type ListOptions = {
  kind?: MediaKind;
  actor?: string;
  q?: string;
  sort?: 'title' | 'recent';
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

export type ActorCount = { name: string; videoCount: number };

export const listActors = (r?: RequestOptions) => getJSON<{ items: ActorCount[] }>('/api/actors', r);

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
    : `${baseUrl}/api/media/${encodeURIComponent(m.id)}/thumbnail?v=${encodeURIComponent(m.version)}`;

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
