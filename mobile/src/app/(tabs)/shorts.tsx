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
import { TextTabs, type TextTab } from '@/components/TextTabs';
import { haptic } from '@/haptics';
import { useActive } from '@/hooks/useActive';
import { useAsync } from '@/hooks/useAsync';
import { useKeys } from '@/hooks/useKeys';
import { ComicShort } from '@/shorts/ComicShort';
import { useShortsPool } from '@/shorts/useShortsPool';
import { VideoShort } from '@/shorts/VideoShort';
import { useActors } from '@/hooks/useActors';
import { useSettings, type ShortsKind } from '@/settings/settings';
import { hitTarget, palette, radius, scrim, space, useTabInset, useWide } from '@/theme/theme';

type Feed = { seed: string; items: ShortItem[]; cursor?: string };
type Viewable = { index?: number | null; isViewable: boolean };

/**
 * Shorts: a vertical swipe feed mixing film clips and comic page runs, shuffled by a session seed,
 * or of one kind only, chosen along the top.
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
  // Which kind the feed shows. Anime is offered once there is some.
  const { shortsKind, setShortsKind } = useSettings();
  const { actors: series } = useActors('series');
  const hasAnime = !!series?.length;
  const kind: ShortsKind = shortsKind === 'anime' && series && !hasAnime ? 'all' : shortsKind;
  const asked = kind === 'all' ? undefined : kind;
  const tabs = KINDS.filter((k) => k.value !== 'anime' || hasAnime || kind === 'anime');

  // First page through useAsync (no seed: the server shuffles anew each time); later pages of the
  // same seed append.
  const first = useAsync((signal) => getShorts({ kind: asked, limit: 10 }, { signal }), [asked]);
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
      const page = await getShorts({ kind: asked, seed: feed.seed, cursor: feed.cursor, limit: 10 });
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
  const { viewsFor, stepOf, move } = useShortsPool(items, index, active, muted);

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
        views={viewsFor(i)}
        step={stepOf(i)}
        onStep={(by) => i === index && move(by)}
        height={height}
        topInset={insets.top + BAR}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        bottomInset={tabInset}
      />
    ) : (
      <ComicShort
        item={item}
        active={i === index && active}
        height={height}
        topInset={insets.top + BAR}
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
        title={
          kind === 'all' ? 'No shorts yet' : `No ${KINDS.find((k) => k.value === kind)?.label.toLowerCase()} shorts yet`
        }
        detail={
          kind === 'comic'
            ? 'Comics appear as soon as a scan finds them. Pull down to check again.'
            : kind === 'all'
              ? 'Clips are cut from your films after a scan; comics appear straight away. Pull down to check again.'
              : 'Clips are cut after a scan, a few at a time. Pull down to check again.'
        }
      />
    );
  else
    body = (
      <FlatList
        ref={list}
        key={`${kind}:${seed}`}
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
      <View style={[styles.bar, { paddingTop: insets.top, backgroundImage: scrim.down }]} pointerEvents="box-none">
        <TextTabs
          tabs={tabs}
          value={kind}
          onChange={(k) => {
            setShortsKind(k);
            list.current?.scrollToOffset({ offset: 0, animated: false });
          }}
          color={palette.dark.text}
        />
      </View>
      {items.length > 1 && (
        <View style={[styles.shuffle, { top: insets.top + space.xs }]}>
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

/** The row of kinds along the top; comics' page bars sit below it. */
const BAR = hitTarget + space.xs;
const KINDS: TextTab<ShortsKind>[] = [
  { value: 'all', label: 'All' },
  { value: 'video', label: 'Videos' },
  { value: 'anime', label: 'Anime' },
  { value: 'comic', label: 'Comics' },
];

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.dark.bg },
  // Room on the right for the shuffle button.
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingLeft: space.lg,
    paddingRight: space.lg + hitTarget + space.md,
    paddingBottom: space.md,
  },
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
