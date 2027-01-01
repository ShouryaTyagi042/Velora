import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { authedSource } from '@/api/client';
import { shuffledComicPages } from '@/api/comicPages';
import { getPages, pageUrl } from '@/api/media';
import { absolute, type ComicShortItem } from '@/api/shorts';
import { authHeaders } from '@/auth/token';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { openDetails, readComic } from '@/nav';
import { useSettings } from '@/settings/settings';
import { hitTarget, palette, radius, scrim, space } from '@/theme/theme';

import { Rail, RAIL_SPACE } from './Rail';

const c = palette.dark;
/** Fifteen pages in about the 30 seconds of a film's clip. */
const PAGE_MS = 2000;
/** How many pages the server gives a comic that has more. */
const SHORT_PAGES = 15;

type Props = { item: ComicShortItem; active: boolean; height: number; topInset: number; bottomInset: number };

/** Pages from the start, middle and end: auto-advances, tap left/right to step, hold to pause. */
export function ComicShort({ item, active, height, topInset, bottomInset }: Props) {
  const [at, setPage] = useState(0);
  const [held, setHeld] = useState(false);
  // Pages picked here instead of the server's, after a shuffle.
  const [picked, setPicked] = useState<number[]>();
  const [busy, setBusy] = useState(false);
  const { shortsCovers } = useSettings();
  const inside = picked
    ? picked.map((n) => ({ n, url: pageUrl(item.mediaId, n, item.version) }))
    : item.pageUrls.map((u, i) => ({ n: item.pages?.[i] ?? item.startPage + i, url: absolute(u) }));
  // The cover first when asked for, unless the pages start with it already.
  const shown =
    shortsCovers && inside[0]?.n !== 1 ? [{ n: 1, url: pageUrl(item.mediaId, 1, item.version) }, ...inside] : inside;
  const urls = shown.map((p) => p.url);
  const last = urls.length - 1;
  const page = Math.min(at, last); // the cover can be turned off while a short is showing
  const numberOf = (i: number) => shown[i]?.n ?? 1;
  // A comic shown whole has no other pages to show.
  const shuffles = item.pageUrls.length >= SHORT_PAGES;
  const shuffle = async () => {
    haptic.tap();
    setBusy(true);
    try {
      const { pageCount } = await getPages(item.mediaId);
      const next = shuffledComicPages(pageCount, item.pageUrls.length);
      // The first two ready before they show, as the feed does for the next comic.
      await Image.prefetch(
        next.slice(0, 2).map((n) => pageUrl(item.mediaId, n, item.version)),
        { cachePolicy: 'disk', headers: authHeaders() },
      ).catch(() => {});
      setPicked(next);
      setPage(0);
    } catch {
      // Left as it was: the pages showing are still good, and the button can be pressed again.
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!active || held || page >= last) return;
    const t = setTimeout(() => setPage((p) => Math.min(p + 1, last)), PAGE_MS);
    return () => clearTimeout(t);
  }, [active, held, page, last]);

  const step = (d: number) => {
    haptic.tap();
    setPage((p) => Math.min(Math.max(p + d, 0), last));
  };

  return (
    <View style={[styles.root, { height }]}>
      <Image
        source={authedSource(urls[page])}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        cachePolicy="disk"
        transition={0}
        accessibilityLabel={`${item.title}, page ${numberOf(page)}`}
      />
      <View style={styles.zones}>
        {[-1, 1].map((d) => (
          <Pressable
            key={d}
            style={styles.flex}
            onPress={() => step(d)}
            onLongPress={() => setHeld(true)}
            onPressOut={() => setHeld(false)}
            delayLongPress={250}
            accessibilityRole="button"
            accessibilityLabel={d < 0 ? 'Previous page' : 'Next page'}
          />
        ))}
      </View>
      <View style={[styles.bars, { top: topInset + space.sm }]} pointerEvents="none">
        {urls.map((u, i) => (
          <View key={u} style={[styles.bar, { backgroundColor: i <= page ? c.text : c.progressTrack }]} />
        ))}
      </View>
      <View
        style={[styles.bottom, { paddingBottom: bottomInset + space.lg, backgroundImage: scrim.up }]}
        pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.title}. Details`}
          onPress={() => openDetails(item.mediaId)}
          style={({ pressed }) => [styles.title, { opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="title" color={c.text} numberOfLines={2}>
            {item.title}
          </Text>
        </Pressable>
        <Text variant="meta" color={c.textMuted}>
          Page {numberOf(page)}
        </Text>
        <Button
          title="Read from here"
          icon="comic"
          dark
          onPress={() => {
            haptic.impact();
            readComic(item.mediaId, item.title, numberOf(page));
          }}
          style={styles.cta}
        />
      </View>
      <Rail
        item={item}
        bottom={bottomInset + space.lg}
        shuffle={shuffles ? { onPress: () => void shuffle(), busy } : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', backgroundColor: c.bg },
  flex: { flex: 1 },
  zones: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  bars: { position: 'absolute', left: space.md, right: space.md, flexDirection: 'row', gap: space.xs },
  bar: { flex: 1, height: 3, borderRadius: radius.pill },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingLeft: space.lg,
    paddingRight: RAIL_SPACE + space.md,
    // Taller than on films: pages are often white behind the title.
    paddingTop: space.xxl * 4,
    gap: space.xs,
  },
  title: { alignSelf: 'flex-start' },
  cta: { alignSelf: 'flex-start', marginTop: space.sm, minHeight: hitTarget },
});
