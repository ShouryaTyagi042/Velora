import type { ReactElement } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View, type RefreshControlProps } from 'react-native';

import type { MediaKind } from '@/api/media';
import type { usePagedList } from '@/hooks/usePagedList';
import type { LibraryLayout } from '@/settings/settings';
import { space, useGrid } from '@/theme/theme';

import { ErrorView } from './ErrorView';
import { MediaCard, MediaRow, ROW_THUMB } from './MediaCard';
import { Notice } from './Notice';
import { CardGridSkeleton, ListSkeleton } from './Skeleton';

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
};

/** The narrowest a card may get before a column is dropped, and the fewest columns on a phone. */
const COLUMNS = {
  grid: { video: 250, comic: 150, fewest: 2 },
  large: { video: 420, comic: 300, fewest: 1 },
  list: { video: 420, comic: 420, fewest: 1 },
};

/** Every video or comic of a list, loading more as it scrolls. */
export function MediaGrid({ kind, layout, list, header, empty, refreshControl, bottomInset = 0, on, rail }: Props) {
  const video = kind === 'video';
  const { columns, cardWidth, gap, gutter } = useGrid(COLUMNS[layout][kind], {
    fewest: COLUMNS[layout].fewest,
    rail,
  });
  const rows = layout === 'list';
  const Item = rows ? MediaRow : MediaCard;
  const { state, items, loadMore, loadingMore, moreError, refetch } = list;
  return (
    <FlatList
      key={`${layout}${columns}`} // FlatList can't change its column count in place
      data={items ?? []}
      keyExtractor={(m) => m.id}
      renderItem={({ item }) => (
        <View style={columns === 1 && { paddingHorizontal: gutter }}>
          <Item media={item} width={cardWidth} on={on} />
        </View>
      )}
      numColumns={columns}
      columnWrapperStyle={columns > 1 && { gap, paddingHorizontal: gutter }}
      contentContainerStyle={[styles.content, rows && styles.rows, { paddingBottom: bottomInset + space.xxl }]}
      refreshControl={refreshControl}
      ListHeaderComponent={header}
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
    />
  );
}

const styles = StyleSheet.create({
  content: { rowGap: space.xl, flexGrow: 1 },
  rows: { rowGap: space.md },
  footer: { paddingVertical: space.lg },
});
