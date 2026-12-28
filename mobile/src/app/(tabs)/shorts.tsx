import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, FlatList, RefreshControl, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getShorts, absolute, type ShortItem } from '@/api/shorts';
import { authHeaders } from '@/auth/token';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView } from '@/components/ErrorView';
import { Loading } from '@/components/Loading';
import { useAsync } from '@/hooks/useAsync';
import { ComicShort } from '@/shorts/ComicShort';
import { useShortsPool } from '@/shorts/useShortsPool';
import { VideoShort } from '@/shorts/VideoShort';
import { palette } from '@/theme/theme';

type Feed = { seed: string; items: ShortItem[]; cursor?: string };
type Viewable = { index?: number | null; isViewable: boolean };

/**
 * Shorts: a vertical swipe feed mixing film clips and comic page runs, shuffled by a session seed.
 * Pull down for a new shuffle. Nothing here writes progress: browsing isn't watching.
 */
export default function Shorts() {
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const [index, setIndex] = useState(0);
  const [focused, setFocused] = useState(true);
  const [foreground, setForeground] = useState(true);
  const [muted, setMuted] = useState(false);

  // First page through useAsync (a refresh bumps the nonce: no seed = the server picks a new
  // shuffle); later pages of the same seed append.
  const [nonce, setNonce] = useState(0);
  const first = useAsync((signal) => getShorts({ limit: 10 }, { signal }), [nonce]);
  const [more, setMore] = useState<Feed | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const base = first.state.data;
  const feed: Feed | null = useMemo(
    () =>
      base
        ? more && more.seed === base.seed
          ? more
          : { seed: base.seed, items: base.items, cursor: base.nextCursor }
        : null,
    [base, more],
  );

  const loadMore = async () => {
    if (!feed?.cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getShorts({ seed: feed.seed, cursor: feed.cursor, limit: 10 });
      setMore({ seed: feed.seed, items: [...feed.items, ...page.items], cursor: page.nextCursor });
    } catch {
      // the next end-reached tries again
    } finally {
      setLoadingMore(false);
    }
  };
  const refresh = () => {
    setMore(null);
    setIndex(0);
    setNonce((n) => n + 1);
  };

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);

  const items = useMemo(() => feed?.items ?? [], [feed]);
  const { playerFor } = useShortsPool(items, index, focused && foreground, muted);

  // Warm the next comic's pages so it opens instantly.
  useEffect(() => {
    const next = items.slice(index + 1, index + 3).find((i) => i.kind === 'comic');
    if (next && next.kind === 'comic')
      Image.prefetch(next.pageUrls.slice(0, 2).map(absolute), { cachePolicy: 'disk', headers: authHeaders() }).catch(
        () => {},
      );
  }, [items, index]);

  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: Viewable[] }) => {
    const v = viewableItems.find((x) => x.isViewable && x.index != null);
    if (v?.index != null) setIndex(v.index);
  });

  const renderItem = ({ item, index: i }: { item: ShortItem; index: number }) =>
    item.kind === 'video' ? (
      <VideoShort
        item={item}
        player={playerFor(i)}
        height={height}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        bottomInset={insets.bottom + 56}
      />
    ) : (
      <ComicShort
        item={item}
        active={i === index && focused && foreground}
        height={height}
        topInset={insets.top}
        bottomInset={insets.bottom + 56}
      />
    );

  let body;
  if (first.state.status === 'error' && !feed) body = <ErrorView error={first.state.error} onRetry={first.refetch} />;
  else if (!feed || height === 0) body = <Loading />;
  else if (items.length === 0)
    body = (
      <EmptyView
        title="No shorts yet"
        detail="Clips are cut from your films after a scan; comics appear straight away. Pull down to check again."
      />
    );
  else
    body = (
      <FlatList
        data={items}
        keyExtractor={(it) => `${it.kind}-${it.mediaId}`}
        renderItem={renderItem}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 80 }}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={2}
        windowSize={5}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        refreshControl={
          <RefreshControl
            refreshing={first.state.status === 'loading'}
            onRefresh={refresh}
            tintColor={palette.dark.text}
          />
        }
        contentInsetAdjustmentBehavior="never"
      />
    );

  return (
    <View style={styles.root} onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: palette.dark.bg } });
