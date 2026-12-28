import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getPages, pageUrl } from '@/api/media';
import { ComicPage } from '@/components/ComicPage';
import { ErrorView } from '@/components/ErrorView';
import { Loading } from '@/components/Loading';
import { Text } from '@/components/Text';
import { useAsync } from '@/hooks/useAsync';
import { usePreload } from '@/hooks/usePreload';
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

      {chrome && (
        <>
          <View style={[styles.top, { paddingTop: insets.top + space.sm, backgroundColor: c.overlay }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close reader"
              onPress={() => router.back()}
              style={styles.iconBtn}>
              <Text variant="title" color={c.text}>
                ✕
              </Text>
            </Pressable>
            <Text variant="headline" color={c.text} numberOfLines={1} style={styles.flex}>
              {title ?? ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={horizontal ? 'Switch to vertical scrolling' : 'Switch to horizontal paging'}
              onPress={() => setReadingDirection(horizontal ? 'vertical' : 'horizontal')}
              style={styles.iconBtn}>
              <Text variant="title" color={c.text}>
                {horizontal ? '⇆' : '⇅'}
              </Text>
            </Pressable>
          </View>
          <View
            pointerEvents="none"
            style={[styles.indicator, { bottom: insets.bottom + space.lg, backgroundColor: c.overlay }]}>
            <Text variant="caption" color={c.text} accessibilityLiveRegion="polite">
              {index + 1} / {pageCount}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

export default function ReaderScreen() {
  const { id, title, page } = useLocalSearchParams<{ id: string; title?: string; page?: string }>();
  const { state, refetch } = useAsync((signal) => getPages(id, { signal }), [id]);
  if (state.status === 'error' && !state.data) {
    return (
      <View style={styles.root}>
        <ErrorView error={state.error} onRetry={refetch} />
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
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.md,
    paddingBottom: space.sm,
    gap: space.sm,
  },
  iconBtn: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
  indicator: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
  },
});
