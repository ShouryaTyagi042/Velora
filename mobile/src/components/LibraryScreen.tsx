import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  type ListRenderItem,
} from 'react-native';

import { listMedia, type Media, type MediaKind } from '@/api/media';
import { useAsync } from '@/hooks/useAsync';
import { radius, space, useColors } from '@/theme/theme';

import { EmptyView } from './EmptyView';
import { ErrorView } from './ErrorView';
import { Loading } from './Loading';
import { MediaCard } from './MediaCard';
import { Screen } from './Screen';
import { Text } from './Text';

const COLUMNS = 2;

/** The Videos and Comics tabs: a 2-column grid of one kind, optionally filtered by ?actor=. */
export function LibraryScreen({ kind, title }: { kind: MediaKind; title: string }) {
  const c = useColors();
  const { actor } = useLocalSearchParams<{ actor?: string }>();
  const { width } = useWindowDimensions();
  const cardWidth = (width - space.lg * 2 - space.md * (COLUMNS - 1)) / COLUMNS;

  const { state, refetch } = useAsync((signal) => listMedia({ kind, actor }, { signal }), [kind, actor]);

  const renderItem: ListRenderItem<Media> = useCallback(
    ({ item }) => <MediaCard media={item} width={cardWidth} />,
    [cardWidth],
  );

  const actorChip = actor ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Clear filter ${actor}`}
      onPress={() => router.setParams({ actor: undefined })}
      style={[styles.filter, { backgroundColor: c.accent }]}>
      <Text variant="caption" color={c.accentText}>
        {actor} ✕
      </Text>
    </Pressable>
  ) : null;

  let body;
  if (state.status === 'error' && !state.data) {
    body = <ErrorView error={state.error} onRetry={refetch} />;
  } else if (!state.data) {
    body = <Loading />;
  } else {
    body = (
      <FlatList
        data={state.data.items}
        keyExtractor={(m) => m.id}
        renderItem={renderItem}
        numColumns={COLUMNS}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={state.status === 'loading'} onRefresh={refetch} />}
        ListEmptyComponent={
          <EmptyView
            title={actor ? `No ${title.toLowerCase()} with ${actor}` : `No ${title.toLowerCase()} yet`}
            detail={
              kind === 'video'
                ? 'Add files under movies/<actor>/ and rescan.'
                : 'Add a folder of page images under comics/ and rescan.'
            }
          />
        }
        initialNumToRender={8}
        windowSize={7}
      />
    );
  }

  return (
    <Screen title={actor ?? title} trailing={actorChip}>
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.lg, flexGrow: 1 },
  row: { gap: space.md },
  filter: { paddingHorizontal: space.md, minHeight: 32, borderRadius: radius.pill, justifyContent: 'center' },
});
