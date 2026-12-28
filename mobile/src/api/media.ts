import { getJSON } from './client';

// Mirrors server/internal/media.Media. Keep the two in step.
export type Kind = 'video' | 'comic';

export type Media = {
  id: string;
  title: string;
  kind: Kind;
  sizeBytes: number;
  addedAt: string; // RFC 3339
};

export type MediaList = { items: Media[] };

export const listMedia = () => getJSON<MediaList>('/api/media');
export const getMedia = (id: string) => getJSON<Media>(`/api/media/${encodeURIComponent(id)}`);
