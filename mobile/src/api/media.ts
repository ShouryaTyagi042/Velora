import { baseUrl, getJSON, query, type RequestOptions } from './client';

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
};

export type MediaList = { items: Media[] };
export type ListOptions = { kind?: MediaKind; actor?: string };

export const listMedia = (o: ListOptions = {}, r?: RequestOptions) =>
  getJSON<MediaList>(`/api/media${query({ kind: o.kind, actor: o.actor })}`, r);

export const getMedia = (id: string, r?: RequestOptions) => getJSON<Media>(`/api/media/${encodeURIComponent(id)}`, r);

export const streamUrl = (id: string) => `${baseUrl}/api/media/${encodeURIComponent(id)}/stream`;
