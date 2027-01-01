import { useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View, type RefreshControlProps } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';

import type { Media, MediaKind } from '@/api/media';
import { MAX_LIVE } from '@/hooks/useActorClips';
import type { usePagedList } from '@/hooks/usePagedList';
import { useLiveList, type Box } from '@/live/Live';
import type { LibraryLayout } from '@/settings/settings';
import { motion, radius, space, useColors, useGrid } from '@/theme/theme';

import { ErrorView } from './ErrorView';
import { LayoutMenu } from './LayoutMenu';
import { MediaCard, MediaRow, ROW_THUMB } from './MediaCard';
import { Notice } from './Notice';
import { CardGridSkeleton, ListSkeleton } from './Skeleton';
import { Surface } from './Surface';

type Props = {
  kind: MediaKind;
  layout: LibraryLayout;
  list: ReturnType<typeof usePagedList>;
  /** Scrolls with the grid, and stays put while the grid loads or fails. */
  header?: ReactElement;
  empty: ReactElement;
  refreshControl?: ReactElement<RefreshControlProps>;
  bottomInset?: number;
  /** On an actor's page: their name, so cards name only the others. */
  on?: string;
  /** Beside the web's side navigation. */
  rail?: boolean;
  /**
   * The layout button that is in the header: once the header has scrolled away, the same button
   * floats in the corner, so a long list can be changed without going back up.
   */
  layoutMenu?: { value: LibraryLayout; onChange: (v: LibraryLayout) => void };
  /** Something in the header is playing: the cards wait. */
  still?: boolean;
  /** How far down it is scrolled. */
  onScrolled?: (y: number) => void;
};

/** The narrowest a card may get before a column is dropped, and the fewest columns on a phone. */
const COLUMNS = {
  grid: { video: 250, comic: 150, fewest: 2 },
  large: { video: 420, comic: 300, fewest: 1 },
  list: { video: 420, comic: 420, fewest: 1 },
};

/** Every video or comic of a list, loading more as it scrolls. The first few on screen play. */
export function MediaGrid({
  kind,
  layout,
  list,
  header,
  empty,
  refreshControl,
  bottomInset = 0,
  on,
  rail,
  still = false,
  onScrolled,
  layoutMenu,
}: Props) {
  const c = useColors();
  const video = kind === 'video';
  const { columns, cardWidth, gap, gutter } = useGrid(COLUMNS[layout][kind], {
    fewest: COLUMNS[layout].fewest,
    rail,
  });
  const rows = layout === 'list';
  const large = layout === 'large';
  const { state, items, loadMore, loadingMore, moreError, refetch } = list;
  const box = useRef<Box>(null);
  const { live: mine, take } = useLiveList('grid', box);
  const live = mine && !still;
  const y = useRef(0);
  const headerHeight = useRef(0);
  const [floating, setFloating] = useState(false);
  const [front, setFront] = useState<string[]>([]);
  // A FlatList can't be given another one later.
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: { item: Media }[] }) => {
    setFront(viewableItems.slice(0, MAX_LIVE).map((v) => v.item.id));
  });
  return (
    <View ref={box} collapsable={false} style={styles.box}>
      <FlatList
        key={`${layout}${columns}`} // FlatList can't change its column count in place
        data={items ?? []}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => (
          <View style={columns === 1 && { paddingHorizontal: gutter }}>
            {rows ? (
              <MediaRow media={item} width={cardWidth} on={on} live={live && front.includes(item.id)} />
            ) : (
              <MediaCard
                media={item}
                width={cardWidth}
                on={on}
                live={live && front.includes(item.id)}
                large={large}
                // In a library only a card one to a row is heard, and only by its own button or the setting.
                sound={large ? 'speaker' : 'silent'}
              />
            )}
          </View>
        )}
        numColumns={columns}
        columnWrapperStyle={columns > 1 && { gap, paddingHorizontal: gutter }}
        contentContainerStyle={[
          styles.content,
          (rows || large) && styles.rows,
          { paddingBottom: bottomInset + space.xxl },
        ]}
        refreshControl={refreshControl}
        ListHeaderComponent={
          header && (
            <View
              onLayout={(e) => {
                headerHeight.current = e.nativeEvent.layout.height;
              }}>
              {header}
            </View>
          )
        }
        ListEmptyComponent={
          items ? (
            empty
          ) : state.status === 'error' ? (
            <ErrorView error={state.error} onRetry={refetch} />
          ) : rows ? (
            <ListSkeleton
              columns={columns}
              rowWidth={cardWidth}
              thumb={ROW_THUMB[kind]}
              aspect={video ? 16 / 9 : 2 / 3}
              gap={gap}
              gutter={gutter}
            />
          ) : (
            <CardGridSkeleton
              columns={columns}
              cardWidth={cardWidth}
              aspect={video ? 16 / 9 : 2 / 3}
              gap={gap}
              gutter={gutter}
              bare={large}
            />
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.footer} />
          ) : moreError ? (
            <View style={{ paddingHorizontal: gutter }}>
              <Notice text="Couldn’t load the rest." action="Try again" onPress={() => void loadMore()} />
            </View>
          ) : undefined
        }
        onEndReached={moreError ? undefined : loadMore}
        onEndReachedThreshold={0.6}
        initialNumToRender={12}
        windowSize={7}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
        onScroll={(e) => {
          const to = e.nativeEvent.contentOffset.y;
          if (Math.abs(to - y.current) > 1) take();
          y.current = to;
          onScrolled?.(to);
          // Past the header's own button, less a little: the two are never both out of reach.
          const past = to > Math.max(headerHeight.current - space.xxl, space.xxl * 2);
          if (past !== floating) setFloating(past);
        }}
        scrollEventThrottle={64}
      />
      {layoutMenu && floating && (
        <Animated.View
          entering={FadeIn.duration(motion.fast).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(motion.fast).reduceMotion(ReduceMotion.System)}
          style={[styles.float, { right: gutter, bottom: bottomInset + space.md }]}>
          <Surface role="control" interactive style={styles.pill}>
            <LayoutMenu
              value={layoutMenu.value}
              color={c.text}
              onChange={(to) => {
                setFloating(false); // the new layout is a new list, at its top
                layoutMenu.onChange(to);
              }}
            />
          </Surface>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1 },
  content: { rowGap: space.xl, flexGrow: 1 },
  rows: { rowGap: space.md },
  footer: { paddingVertical: space.lg },
  float: { position: 'absolute' },
  pill: { borderRadius: radius.pill, overflow: 'hidden' },
});
