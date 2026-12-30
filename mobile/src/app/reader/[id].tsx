import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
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

type Viewable = { index?: number | null; isViewable: boolean };

type ReaderProps = {
  id: string;
  title?: string;
  pageCount: number;
  version: string;
  initialPage: number; // 1-based
  onPageChange?: (page: number) => void;
};

/** The paged reader. Exported so M10 can wrap it with progress sync. */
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

  // FlatList requires onViewableItemsChanged to never change identity: create it once.
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: Viewable[] }) => {
    const first = viewableItems.find((v) => v.isViewable && v.index != null);
    if (first?.index != null) setIndex(first.index);
  });
  useEffect(() => {
    onPageChange?.(index + 1);
  }, [index, onPageChange]);
  // A light tick on each page turn (not on the first render).
  const [firstIndex] = useState(index);
  useEffect(() => {
    if (index !== firstIndex) haptic.tap();
  }, [index, firstIndex]);

  const list = useRef<FlatList<string>>(null);
  const goTo = (i: number) => {
    const next = Math.min(Math.max(i, 0), pageCount - 1);
    list.current?.scrollToIndex({ index: next, animated: false });
    setIndex(next);
  };
  const [jump, setJump] = useState<number | null>(null); // the page under the thumb while scrubbing
  useKeys((key) => {
    if (key === 'Escape') close();
    else if (key === 'ArrowRight' || key === 'ArrowDown' || key === ' ' || key === 'PageDown') goTo(index + 1);
    else if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp') goTo(index - 1);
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
        height={height}
        onZoomChange={setZoomed}
        onTap={toggleChrome}
        label={`Page ${i + 1} of ${pageCount}`}
      />
    ),
    [width, height, toggleChrome, pageCount],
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
        horizontal={horizontal}
        pagingEnabled
        scrollEnabled={!zoomed}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        initialScrollIndex={index}
        getItemLayout={(_, i) => {
          const size = horizontal ? width : height;
          return { length: size, offset: size * i, index: i };
        }}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        windowSize={3}
        initialNumToRender={1}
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
              <IconButton
                icon={horizontal ? 'horizontal' : 'vertical'}
                text={horizontal ? 'Sideways' : 'Down'}
                label={horizontal ? 'Pages turn sideways. Switch to down' : 'Pages turn down. Switch to sideways'}
                onPress={() => {
                  haptic.tap();
                  setReadingDirection(horizontal ? 'vertical' : 'horizontal');
                }}
                color={c.text}
              />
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: hitTarget,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    gap: space.md,
  },
  count: { fontVariant: ['tabular-nums'] },
});
