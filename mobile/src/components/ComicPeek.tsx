import { Image } from 'expo-image';
import { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authedSource } from '@/api/client';
import { comicPages } from '@/api/comicPages';
import { pageUrl, type Media } from '@/api/media';
import { haptic } from '@/haptics';
import { readComic } from '@/nav';
import { fill, palette, radius, space, useReduceMotion } from '@/theme/theme';

import { Button } from './Button';
import { usePageTurn } from './MediaLoop';
import { Text } from './Text';

const c = palette.dark;
/** More pages than a card turns through, after the cover: from the start, more of the middle, the end. */
const PAGES = 18;
const PAGE_MS = 1500;
const FIRST_MS = 900;
const FADE_MS = 200;

/** A comic held on its card: its first pages, large, turning over the page until a tap closes it. */
export function ComicPeek({ media, onClose }: { media: Media; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const count = media.comic?.pageCount ?? 1;
  const pages = useMemo(() => [1, ...comicPages(count, PAGES).filter((p) => p !== 1)], [count]);
  const last = pages.length;
  const step = usePageTurn(last, PAGE_MS, FIRST_MS);
  const page = pages[step - 1];
  // As large as fits, leaving room for the title and the button under it.
  const room = height - insets.top - insets.bottom - 160;
  const w = Math.min(width - space.lg * 2, (room * 2) / 3, 560);
  return (
    <Modal
      visible
      transparent
      animationType={reduce ? 'none' : 'fade'}
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent>
      <Pressable
        style={[fill, styles.scrim]}
        onPress={onClose}
        focusable={false}
        accessibilityRole="button"
        accessibilityLabel="Close"
      />
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]} pointerEvents="box-none">
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={`${media.title}, page ${page} of ${count}. Close`}
          style={[styles.page, { width: w }]}>
          <Image
            source={authedSource(pageUrl(media.id, page, media.version))}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            cachePolicy="disk"
            transition={reduce ? 0 : FADE_MS}
            accessible={false}
          />
          {/* The next page, out of sight, so it is ready when its turn comes. */}
          {last > 1 && (
            <Image
              source={authedSource(pageUrl(media.id, pages[step % last], media.version))}
              style={styles.hidden}
              cachePolicy="disk"
              accessible={false}
            />
          )}
        </Pressable>
        {last > 1 && (
          <View style={[styles.bars, { width: w }]} pointerEvents="none">
            {Array.from({ length: last }, (_, i) => (
              <View key={i} style={[styles.bar, { backgroundColor: i < step ? c.text : c.progressTrack }]} />
            ))}
          </View>
        )}
        <View style={[styles.words, { width: w }]} pointerEvents="box-none">
          <Text variant="title" color={c.text} numberOfLines={2} style={styles.title}>
            {media.title}
          </Text>
          <Button
            title="Read"
            icon="comic"
            dark
            onPress={() => {
              haptic.impact();
              onClose();
              readComic(media.id, media.title, page);
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(0,0,0,0.85)' },
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  page: { aspectRatio: 2 / 3, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: c.bg },
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  bars: { flexDirection: 'row', gap: space.xs },
  bar: { flex: 1, height: 3, borderRadius: radius.pill },
  title: { flex: 1 },
  words: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
});
