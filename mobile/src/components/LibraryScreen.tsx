import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  type ListRenderItem,
} from 'react-native';

import { listActors, type Media, type MediaKind } from '@/api/media';
import { useMediaFolder } from '@/auth/useMediaFolder';
import { haptic } from '@/haptics';
import { useAsync } from '@/hooks/useAsync';
import { usePagedList } from '@/hooks/usePagedList';
import { useScan } from '@/hooks/useScan';
import { PreviewProvider, usePreview } from '@/preview/PreviewProvider';
import { hitTarget, radius, space, useColors } from '@/theme/theme';

import { EmptyView } from './EmptyView';
import { ErrorView } from './ErrorView';
import { MediaCard } from './MediaCard';
import { Screen } from './Screen';
import { CardGridSkeleton } from './Skeleton';
import { Surface } from './Surface';
import { Text } from './Text';

const COLUMNS = 2;

function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={selected ? `${label}, selected` : label}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? c.accent : 'transparent', opacity: pressed ? 0.7 : 1 },
      ]}>
      <Text variant="caption" color={selected ? c.accentText : c.text}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Videos: actor chips on a glass bar; tapping one filters, tapping it again clears. */
function ActorBar({ actor }: { actor?: string }) {
  const { state } = useAsync((signal) => listActors({ signal }), []);
  const actors = state.data?.items ?? [];
  if (actors.length === 0) return null;
  const set = (name?: string) => router.setParams({ actor: name });
  return (
    <Surface role="bar" style={styles.bar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.barContent}>
        <FilterChip label="All" selected={!actor} onPress={() => set(undefined)} />
        {actors.map((a) => (
          <FilterChip
            key={a.name}
            label={`${a.name} · ${a.videoCount}`}
            selected={actor === a.name}
            onPress={() => set(actor === a.name ? undefined : a.name)}
          />
        ))}
      </ScrollView>
    </Surface>
  );
}

/** The Videos and Comics tabs: a 2-column grid of one kind, optionally filtered by ?actor=. */
export function LibraryScreen(props: { kind: MediaKind; title: string }) {
  return (
    <PreviewProvider>
      <Library {...props} />
    </PreviewProvider>
  );
}

function Library({ kind, title }: { kind: MediaKind; title: string }) {
  const preview = usePreview();
  const folder = useMediaFolder();
  const { actor } = useLocalSearchParams<{ actor?: string }>();
  const { width } = useWindowDimensions();
  const cardWidth = (width - space.lg * 2 - space.md * (COLUMNS - 1)) / COLUMNS;
  const aspect = kind === 'video' ? 16 / 9 : 2 / 3;

  const { state, items, loadMore, loadingMore, refetch } = usePagedList({ kind, actor });
  // Pull to refresh = rescan the library on the server, then reload.
  const { scan, scanning, job } = useScan(refetch);
  const renderItem: ListRenderItem<Media> = useCallback(
    ({ item }) => <MediaCard media={item} width={cardWidth} />,
    [cardWidth],
  );

  let body;
  if (state.status === 'error' && !state.data) {
    body = <ErrorView error={state.error} onRetry={refetch} />;
  } else if (!items) {
    body = <CardGridSkeleton columns={COLUMNS} cardWidth={cardWidth} aspect={aspect} />;
  } else {
    body = (
      <FlatList
        data={items}
        onEndReached={loadMore}
        onScrollBeginDrag={preview?.stop}
        onEndReachedThreshold={0.6}
        ListFooterComponent={loadingMore ? <ActivityIndicator style={styles.footer} /> : undefined}
        keyExtractor={(m) => m.id}
        renderItem={renderItem}
        numColumns={COLUMNS}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={scanning || state.status === 'loading'} onRefresh={scan} />}
        ListHeaderComponent={
          scanning ? (
            <Text variant="caption" muted style={styles.scanLine} accessibilityLiveRegion="polite">
              {job && job.total > 0 ? `Scanning… ${job.done} found` : 'Scanning your library…'}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          actor ? (
            <EmptyView
              title={`No videos with ${actor}`}
              detail="Their folder may have been renamed. Pull to refresh after a rescan."
            />
          ) : (
            <EmptyView
              title={`No ${title.toLowerCase()} yet`}
              detail={
                kind === 'video'
                  ? `Put films in ${folder}movies/<actor>/ in the server's library, then pull down here to refresh.`
                  : `Put each comic in its own folder of page images under ${folder}comics/, then pull to refresh.`
              }
            />
          )
        }
        initialNumToRender={8}
        windowSize={7}
      />
    );
  }

  return (
    <Screen title={actor ?? title}>
      {kind === 'video' && <ActorBar actor={actor} />}
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.lg, flexGrow: 1 },
  row: { gap: space.md },
  footer: { paddingVertical: space.lg },
  scanLine: { textAlign: 'center', paddingBottom: space.sm },
  bar: { marginHorizontal: space.lg, marginBottom: space.md, borderRadius: radius.pill },
  barContent: { padding: space.xs, gap: space.xs },
  chip: {
    paddingHorizontal: space.md,
    minHeight: hitTarget - space.sm,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
});
