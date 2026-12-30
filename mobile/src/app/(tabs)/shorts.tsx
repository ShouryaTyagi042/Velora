import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Platform, RefreshControl, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getShorts, absolute, type ShortItem } from '@/api/shorts';
import { authHeaders } from '@/auth/token';
import { useBinned } from '@/binned';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView } from '@/components/ErrorView';
import { IconButton } from '@/components/IconButton';
import { Loading } from '@/components/Loading';
import { haptic } from '@/haptics';
import { useActive } from '@/hooks/useActive';
import { useAsync } from '@/hooks/useAsync';
import { useKeys } from '@/hooks/useKeys';
import { ComicShort } from '@/shorts/ComicShort';
import { useShortsPool } from '@/shorts/useShortsPool';
import { VideoShort } from '@/shorts/VideoShort';
import { palette, radius, scrim, space, useTabInset, useWide } from '@/theme/theme';

type Feed = { seed: string; items: ShortItem[]; cursor?: string };
type Viewable = { index?: number | null; isViewable: boolean };

/**
 * Shorts: a vertical swipe feed mixing film clips and comic page runs, shuffled by a session seed.
 * The button, or pulling down at the top, shuffles again. Nothing here writes progress: browsing isn't watching.
 */
export default function Shorts() {
  const insets = useSafeAreaInsets();
  const tabInset = useTabInset();
  const [height, setHeight] = useState(0);
  // Kept with the shuffle it is a place in: a new shuffle starts at its top.
  const [at, setAt] = useState({ seed: '', index: 0 });
  const active = useActive(); // tabs can mount before they are ever shown
  const [muted, setMuted] = useState(true); // sound is the user's choice, not a surprise

  // First page through useAsync (no seed: the server shuffles anew each time); later pages of the
  // same seed append.
  const first = useAsync((signal) => getShorts({ limit: 10 }, { signal }), []);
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
  const seed = feed?.seed ?? '';
  const index = at.seed === seed ? at.index : 0;
  const shuffling = first.state.status === 'loading';

  const { ids: binned } = useBinned();
  const items = useMemo(() => (feed?.items ?? []).filter((i) => !binned.has(i.mediaId)), [feed, binned]);
  const { playerFor } = useShortsPool(items, index, active, muted);

  // Warm the next comic's pages so it opens instantly.
  useEffect(() => {
    const next = items.slice(index + 1, index + 3).find((i) => i.kind === 'comic');
    if (next && next.kind === 'comic')
      Image.prefetch(next.pageUrls.slice(0, 2).map(absolute), { cachePolicy: 'disk', headers: authHeaders() }).catch(
        () => {},
      );
  }, [items, index]);

  // A mouse or keyboard can't swipe.
  const list = useRef<FlatList<ShortItem>>(null);
  const wide = useWide();
  const goTo = (i: number) => {
    if (i >= 0 && i < items.length) list.current?.scrollToIndex({ index: i, animated: true });
  };
  useKeys((key) => {
    if (!active || height === 0) return false;
    if (key === 'ArrowDown' || key === 'PageDown') goTo(index + 1);
    else if (key === 'ArrowUp' || key === 'PageUp') goTo(index - 1);
    else if (key === 'm') setMuted((m) => !m);
    else return false;
    return true;
  });

  // A FlatList can't be given another one later; each shuffle has a list of its own.
  const onViewable = useMemo(
    () =>
      ({ viewableItems }: { viewableItems: Viewable[] }) => {
        const v = viewableItems.find((x) => x.isViewable && x.index != null);
        if (v?.index != null) setAt({ seed, index: v.index });
      },
    [seed],
  );

  const renderItem = ({ item, index: i }: { item: ShortItem; index: number }) =>
    item.kind === 'video' ? (
      <VideoShort
        item={item}
        player={playerFor(i)}
        height={height}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        bottomInset={tabInset}
      />
    ) : (
      <ComicShort
        item={item}
        active={i === index && active}
        height={height}
        topInset={insets.top}
        bottomInset={tabInset}
      />
    );

  let body;
  if (first.state.status === 'error' && !feed) body = <ErrorView error={first.state.error} onRetry={first.refetch} />;
  else if (!feed || height === 0) body = <Loading />;
  else if (items.length === 0)
    body = (
      <EmptyView
        icon="shorts"
        title="No shorts yet"
        detail="Clips are cut from your films after a scan; comics appear straight away. Pull down to check again."
      />
    );
  else
    body = (
      <FlatList
        ref={list}
        key={seed}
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
          <RefreshControl refreshing={first.refreshing} onRefresh={first.refresh} tintColor={palette.dark.text} />
        }
        contentInsetAdjustmentBehavior="never"
      />
    );

  // A covered screen can report no height; taking it would drop the list and lose the place in it.
  const measure = (e: LayoutChangeEvent) => {
    if (e.nativeEvent.layout.height > 0) setHeight(e.nativeEvent.layout.height);
  };

  return (
    <View style={styles.root} onLayout={measure}>
      {body}
      {items.length > 1 && (
        <View style={[styles.shuffle, { top: insets.top + space.xl }]}>
          <IconButton
            icon="shuffle"
            label="Shuffle shorts"
            onPress={() => {
              haptic.tap();
              first.refetch();
            }}
            disabled={shuffling}
            color={palette.dark.text}
          />
        </View>
      )}
      {Platform.OS === 'web' && wide && items.length > 1 && (
        <View style={styles.steps}>
          <IconButton
            icon="up"
            label="Previous short"
            onPress={() => goTo(index - 1)}
            disabled={index === 0}
            color={palette.dark.text}
          />
          <IconButton
            icon="down"
            label="Next short"
            onPress={() => goTo(index + 1)}
            disabled={index === items.length - 1}
            color={palette.dark.text}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.dark.bg },
  shuffle: { position: 'absolute', right: space.lg, borderRadius: radius.pill, backgroundColor: scrim.badge },
  steps: {
    position: 'absolute',
    right: space.lg,
    top: '50%',
    transform: [{ translateY: -44 }],
    borderRadius: radius.pill,
    backgroundColor: scrim.badge,
  },
});
