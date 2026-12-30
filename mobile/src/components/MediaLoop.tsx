import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';

import { authedSource } from '@/api/client';
import { pageUrl, type Media } from '@/api/media';
import { clipPaths } from '@/api/shorts';

import { ClipLoop } from './ClipLoop';

/** As many pages as a comic short has. */
const PAGES = 6;
const PAGE_MS = 3500;
/** The first turn comes sooner, as a clip would start. */
const FIRST_MS = 600;
const FADE_MS = 400;

/** A film with something to play: its own clips, or the long-press montage until they are cut. */
export const hasClips = (m: Media) => !!m.video && ((m.video.clipCount ?? 0) > 0 || m.video.hasPreview);

/** What a card shows while its list is live: clips of a film, or the first pages of a comic. */
export function MediaLoop({ media }: { media: Media }) {
  const { id, version } = media;
  const count = media.video?.clipCount ?? 0;
  const montage = !!media.video?.hasPreview;
  // The same array every time: a new one would start the loop's clock again.
  const clips = useMemo(() => clipPaths({ id, version, count, montage }), [id, version, count, montage]);
  if (media.kind === 'comic') return <PageLoop media={media} />;
  return clips.length > 0 ? <ClipLoop clips={clips} /> : null;
}

function PageLoop({ media }: { media: Media }) {
  const last = Math.min(media.comic?.pageCount ?? 0, PAGES);
  const [page, setPage] = useState(1); // the cover, which is showing already
  useEffect(() => {
    if (last < 2) return;
    const t = setTimeout(() => setPage((p) => (p % last) + 1), page === 1 ? FIRST_MS : PAGE_MS);
    return () => clearTimeout(t);
  }, [page, last]);
  if (page === 1) return null;
  return (
    <Image
      source={authedSource(pageUrl(media.id, page, media.version))}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      cachePolicy="disk"
      transition={FADE_MS}
      accessible={false}
    />
  );
}
