import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getPages, pageUrl } from '@/api/media';
import { ComicPage } from '@/components/ComicPage';
import { IconButton } from '@/components/IconButton';
import { Surface } from '@/components/Surface';
import { ErrorView } from '@/components/ErrorView';
import { Loading } from '@/components/Loading';
import { Scrubber } from '@/components/Scrubber';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { useAsync } from '@/hooks/useAsync';
import { useKeys } from '@/hooks/useKeys';
import { usePreload } from '@/hooks/usePreload';
import { close } from '@/nav';
import { useProgressSync } from '@/progress/useProgressSync';
import { useSettings } from '@/settings/settings';
import { hitTarget, palette, radius, space } from '@/theme/theme';

// The reader is always on black, like the player.
const c = palette.dark;

type ReaderProps = {
  id: string;
  title?: string;
  pageCount: number;
  version: string;
  initialPage: number; // 1-based
  onPageChange?: (page: number) => void;
};

/** Height over width of a page until it has loaded: most comics are about 2:3. */
const RATIO = 1.5;
/** Seconds a page stays in motion mode: the slider goes from one to four, by half seconds. */
const SPEED = { min: 1, max: 4, step: 0.5, start: 2 } as const;
const seconds = (v: number) => `${Number.isInteger(v) ? v : v.toFixed(1)}s`;

/**
 * The reader. Sideways, one page fills the screen and pages snap. Down, pages run on as one strip,
 * each as wide as the screen, like a PDF: the one above and the one below touch the page you read.
 * Motion turns the pages by itself until paused.
 */
export function Reader({ id, title, pageCount, version, initialPage, onPageChange }: ReaderProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { readingDirection, setReadingDirection } = useSettings();
  const horizontal = readingDirection === 'horizontal';

  const urls = useMemo(
    () => Array.from({ length: pageCount }, (_, i) => pageUrl(id, i + 1, version)),
    [id, pageCount, version],
  );
  const [index, setIndex] = useState(Math.min(Math.max(initialPage, 1), pageCount) - 1);
  const [zoomed, setZoomed] = useState(false);
  const [chrome, setChrome] = useState(true);
  usePreload(urls, index);

  // Down: each page is as tall as its picture is at the screen's width, learned as it loads.
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const onRatio = useCallback((uri: string, r: number) => {
    const ratio = Math.min(Math.max(r, 0.2), 30);
    setRatios((prev) => (Math.abs((prev[uri] ?? RATIO) - ratio) < 0.01 ? prev : { ...prev, [uri]: ratio }));
  }, []);
  const sizes = useMemo(
    () => urls.map((u) => (horizontal ? width : Math.round(width * (ratios[u] ?? RATIO)))),
    [urls, horizontal, width, ratios],
  );
  const offsets = useMemo(() => {
    const o = [0];
    for (const size of sizes) o.push(o[o.length - 1] + size);
    return o;
  }, [sizes]);

  useEffect(() => {
    onPageChange?.(index + 1);
  }, [index, onPageChange]);
  // A light tick on each page turn (not on the first render).
  const [firstIndex] = useState(index);
  useEffect(() => {
    if (index !== firstIndex) haptic.tap();
  }, [index, firstIndex]);

  // The page being read: sideways the one on screen, down the one across the middle of the screen.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { x, y } = e.nativeEvent.contentOffset;
    if (horizontal) {
      setIndex(Math.min(Math.max(Math.round(x / width), 0), pageCount - 1));
      return;
    }
    const mid = y + height / 2;
    let lo = 0;
    let hi = pageCount - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (offsets[m] <= mid) lo = m;
      else hi = m - 1;
    }
    setIndex(lo);
  };

  const list = useRef<FlatList<string>>(null);
  const goTo = (i: number, animated = false) => {
    const next = Math.min(Math.max(i, 0), pageCount - 1);
    list.current?.scrollToIndex({ index: next, animated });
    setIndex(next);
  };

  // Motion: the next page every few seconds, until paused, zoomed, scrubbed, or at the last page.
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(SPEED.start);
  const [jump, setJump] = useState<number | null>(null); // the page under the thumb while scrubbing
  const atEnd = index >= pageCount - 1;
  const shown = playing && !atEnd; // at the last page it stops, and Play starts over
  const moving = shown && !zoomed && jump === null;
  useEffect(() => {
    if (!moving) return;
    const t = setTimeout(() => goTo(index + 1, true), speed * 1000);
    return () => clearTimeout(t);
    // goTo is remade every render; the timer only needs to start again when these change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving, index, speed, pageCount]);
  const togglePlay = () => {
    haptic.tap();
    if (atEnd) {
      goTo(0);
      setPlaying(true);
    } else setPlaying(!playing);
  };
  const step = (d: number) => {
    haptic.tap();
    goTo(index + d, true);
  };

  useKeys((key) => {
    if (key === 'Escape') close();
    else if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'PageDown') goTo(index + 1);
    else if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp') goTo(index - 1);
    else if (key === ' ' || key === 'p') togglePlay();
    else if (key === 'Home') goTo(0);
    else if (key === 'End') goTo(pageCount - 1);
    else return false;
    return true;
  });

  const toggleChrome = useCallback(() => setChrome((v) => !v), []);
  const renderItem = useCallback(
    ({ item, index: i }: { item: string; index: number }) => (
      <ComicPage
        uri={item}
        width={width}
        height={horizontal ? height : sizes[i]}
        onZoomChange={setZoomed}
        onTap={toggleChrome}
        onRatio={horizontal ? undefined : onRatio}
        label={`Page ${i + 1} of ${pageCount}`}
      />
    ),
    [width, height, horizontal, sizes, toggleChrome, onRatio, pageCount],
  );

  return (
    <View style={styles.root}>
      <StatusBar hidden={!chrome} barStyle="light-content" />
      <FlatList
        ref={list}
        key={readingDirection} // a direction change rebuilds the list at the current page
        data={urls}
        keyExtractor={(u) => u}
        renderItem={renderItem}
        extraData={sizes}
        horizontal={horizontal}
        pagingEnabled={horizontal}
        decelerationRate={horizontal ? 'fast' : 'normal'}
        scrollEnabled={!zoomed}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        initialScrollIndex={index}
        getItemLayout={(_, i) => ({ length: sizes[i], offset: offsets[i], index: i })}
        onScroll={onScroll}
        scrollEventThrottle={100}
        // Down: a page above that loads taller or shorter doesn't move the one being read.
        maintainVisibleContentPosition={horizontal ? undefined : { minIndexForVisible: 0 }}
        windowSize={horizontal ? 3 : 5}
        initialNumToRender={horizontal ? 1 : 3}
        maxToRenderPerBatch={2}
      />

      <View
        pointerEvents={chrome ? 'box-none' : 'none'}
        style={[styles.topWrap, { paddingTop: insets.top + space.sm }]}>
        <Surface role="bar" dark hidden={!chrome} style={styles.top}>
          {chrome && (
            <>
              <IconButton icon="close" label="Close reader" onPress={close} color={c.text} />
              <Text variant="label" color={c.text} numberOfLines={1} style={styles.flex}>
                {title ?? ''}
              </Text>
            </>
          )}
        </Surface>
      </View>
      <View
        pointerEvents={chrome ? 'box-none' : 'none'}
        style={[styles.bottomWrap, { paddingBottom: insets.bottom + space.sm }]}>
        <Surface role="bar" dark hidden={!chrome} style={styles.bottom}>
          {chrome && (
            <>
              <View style={styles.row}>
                {pageCount > 1 && (
                  <Scrubber
                    style={styles.flex}
                    value={index + 1}
                    min={1}
                    max={pageCount}
                    step={1}
                    label="Page"
                    format={(v) => String(Math.round(v))}
                    onScrub={(v) => setJump(v === null ? null : Math.round(v))}
                    onCommit={(v) => goTo(Math.round(v) - 1)}
                    bubble
                  />
                )}
                <Text variant="caption" color={c.text} style={styles.count} accessibilityLiveRegion="polite">
                  {jump ?? index + 1} / {pageCount}
                </Text>
              </View>
              <View style={styles.motion}>
                <IconButton
                  icon={horizontal ? 'horizontal' : 'vertical'}
                  label={horizontal ? 'Pages turn sideways. Switch to down' : 'Pages turn down. Switch to sideways'}
                  onPress={() => {
                    haptic.tap();
                    setReadingDirection(horizontal ? 'vertical' : 'horizontal');
                  }}
                  color={c.text}
                />
                {pageCount > 1 && (
                  <>
                    <IconButton
                      icon="previous"
                      label="Previous page"
                      onPress={() => step(-1)}
                      disabled={index === 0}
                      color={c.text}
                    />
                    <IconButton
                      icon={shown ? 'pause' : 'play'}
                      label={shown ? 'Pause motion' : 'Play motion: pages turn by themselves'}
                      onPress={togglePlay}
                      color={c.text}
                    />
                    <IconButton
                      icon="chevron"
                      label="Next page"
                      onPress={() => step(1)}
                      disabled={atEnd}
                      color={c.text}
                    />
                    <Scrubber
                      style={styles.flex}
                      value={speed}
                      min={SPEED.min}
                      max={SPEED.max}
                      step={SPEED.step}
                      label="Seconds a page"
                      format={(v) => seconds(Math.round(v / SPEED.step) * SPEED.step)}
                      onCommit={(v) => setSpeed(Math.round(v / SPEED.step) * SPEED.step)}
                      live
                    />
                    <Text variant="caption" color={c.text} style={[styles.count, styles.speed]}>
                      {seconds(speed)}
                    </Text>
                  </>
                )}
              </View>
            </>
          )}
        </Surface>
      </View>
    </View>
  );
}

export default function ReaderScreen() {
  const { id, title, page } = useLocalSearchParams<{ id: string; title?: string; page?: string }>();
  const insets = useSafeAreaInsets();
  const { state, refetch } = useAsync((signal) => getPages(id, { signal }), [id]);
  if (state.status === 'error' && !state.data) {
    return (
      <View style={styles.root}>
        <ErrorView error={state.error} onRetry={refetch} dark />
        <View style={[styles.escape, { top: insets.top }]}>
          <IconButton icon="close" label="Close reader" onPress={close} color={c.text} />
        </View>
      </View>
    );
  }
  if (!state.data) {
    return (
      <View style={styles.root}>
        <Loading />
      </View>
    );
  }
  return (
    <SyncedReader
      id={id}
      title={title}
      pageCount={state.data.pageCount}
      version={state.data.version}
      initialPage={Number(page) || 1}
    />
  );
}

function SyncedReader(props: Omit<ReaderProps, 'onPageChange'>) {
  const { report } = useProgressSync(props.id);
  const { pageCount } = props;
  const onPageChange = useCallback((page: number) => report({ page, pageCount }), [report, pageCount]);
  return <Reader {...props} onPageChange={onPageChange} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  flex: { flex: 1 },
  escape: { position: 'absolute', left: space.md },
  topWrap: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: space.md },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.sm,
    borderRadius: radius.lg,
    gap: space.sm,
  },
  bottomWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.md },
  bottom: {
    minHeight: hitTarget,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    borderRadius: radius.lg,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: hitTarget, gap: space.md },
  motion: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  speed: { minWidth: 32, textAlign: 'right' },
  count: { fontVariant: ['tabular-nums'] },
});
