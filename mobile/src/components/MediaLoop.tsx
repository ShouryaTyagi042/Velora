import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';

import { authedSource } from '@/api/client';
import { comicPages } from '@/api/comicPages';
import { pageUrl, type Media } from '@/api/media';
import { clipPaths } from '@/api/shorts';

import { ClipLoop } from './ClipLoop';

/** Pages a card turns through after its cover: from the start, more of the middle, the end. */
const PAGES = 6;
const PAGE_MS = 1800;
/** The first turn comes sooner, as a clip would start. */
const FIRST_MS = 400;
const FADE_MS = 200;

/** A film with something to play: its own clips, or the long-press montage until they are cut. */
export const hasClips = (m: Media) => !!m.video && ((m.video.clipCount ?? 0) > 0 || m.video.hasPreview);

/** Its clips have sound to hear: the long-press montage that stands in for them is silent. */
export const hasSound = (m: Media) => (m.video?.clipCount ?? 0) > 0;

/** What a card shows while its list is live: clips of a film, or the first pages of a comic. */
export function MediaLoop({ media, sound }: { media: Media; sound?: boolean }) {
  const { id, version } = media;
  const count = media.video?.clipCount ?? 0;
  const montage = !!media.video?.hasPreview;
  // The same array every time: a new one would start the loop's clock again.
  const clips = useMemo(() => clipPaths({ id, version, count, montage }), [id, version, count, montage]);
  if (media.kind === 'comic') return <PageLoop media={media} />;
  return clips.length > 0 ? <ClipLoop clips={clips} sound={sound} /> : null;
}

/** Which of pages 1…last is showing: it turns every `every` ms, the first time after `first`, and starts again. */
export function usePageTurn(last: number, every: number, first = every) {
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (last < 2) return;
    const t = setTimeout(() => setPage((p) => (p % last) + 1), page === 1 ? first : every);
    return () => clearTimeout(t);
  }, [page, last, every, first]);
  return page;
}

function PageLoop({ media }: { media: Media }) {
  const count = media.comic?.pageCount ?? 0;
  // The cover first, which is showing already, then the picked pages.
  const pages = useMemo(() => [1, ...comicPages(count, PAGES).filter((p) => p !== 1)], [count]);
  const step = usePageTurn(pages.length, PAGE_MS, FIRST_MS);
  const page = pages[step - 1];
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
