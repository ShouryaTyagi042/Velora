import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { authedSource } from '@/api/client';
import { tagCoverUrl, type Tag } from '@/api/media';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView } from '@/components/ErrorView';
import { MediaLoop } from '@/components/MediaLoop';
import { OnPicture } from '@/components/OnPicture';
import { CardGridSkeleton } from '@/components/Skeleton';
import { plural } from '@/format';
import { MAX_LIVE } from '@/hooks/useActorClips';
import { useCover } from '@/hooks/useCover';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { useTags } from '@/hooks/useTags';
import { useLiveList, type Box } from '@/live/Live';
import { openTag } from '@/nav';
import { radius, space, useColors, useGrid, useTabInset } from '@/theme/theme';

const ASPECT = 4 / 3;

/** Every tag, as the video that stands for it; the front few play. */
export function TagsPage() {
  const { tags, state, refetch, refresh, refreshing } = useTags();
  useRefetchOnReturn(refetch);
  const tabInset = useTabInset();
  const { columns, cardWidth, gap, gutter } = useGrid(240);
  const box = useRef<Box>(null);
  const { live } = useLiveList('tags', box);
  const [front, setFront] = useState<string[]>([]);
  // A FlatList can't be given another one later.
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: { item: Tag }[] }) => {
    setFront(viewableItems.slice(0, MAX_LIVE).map((v) => v.item.name));
  });
  if (!tags)
    return state.status === 'error' ? (
      <ErrorView error={state.error} onRetry={refetch} />
    ) : (
      <CardGridSkeleton columns={columns} cardWidth={cardWidth} aspect={ASPECT} gap={gap} gutter={gutter} bare />
    );
  return (
    <View ref={box} collapsable={false} style={styles.flex}>
      <FlatList
        key={columns} // a FlatList can't change its column count in place
        data={tags}
        keyExtractor={(t) => t.name}
        numColumns={columns}
        columnWrapperStyle={columns > 1 && { gap, paddingHorizontal: gutter }}
        contentContainerStyle={[styles.content, { gap, paddingBottom: tabInset + space.xxl }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        renderItem={({ item }) => <TagTile tag={item} width={cardWidth} live={live && front.includes(item.name)} />}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
        ListEmptyComponent={
          <EmptyView
            icon="tag"
            title="No tags yet"
            detail="Press Tags on a video, a comic or a short to give it one. Everything with the same tag is found here."
          />
        }
      />
    </View>
  );
}

function TagTile({ tag, width, live }: { tag: Tag; width: number; live: boolean }) {
  const c = useColors();
  const cover = tagCoverUrl(tag);
  const count = plural(tag.count, 'item');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tag.name}, ${count}`}
      onPress={() => openTag(tag.name)}
      style={({ pressed }) => [
        styles.tile,
        { width, height: Math.round(width / ASPECT), backgroundColor: c.surfaceAlt, opacity: pressed ? 0.75 : 1 },
      ]}>
      {cover && (
        <Image
          source={authedSource(cover)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="disk"
          accessible={false}
        />
      )}
      {live && <CoverLoop tag={tag} />}
      <OnPicture title={tag.name} detail={count} />
    </Pressable>
  );
}

/** Asked for by the few tiles that play, not by every tag. */
function CoverLoop({ tag }: { tag: Tag }) {
  const { film } = useCover(tag.cover);
  return film ? <MediaLoop key={film.id} media={film} /> : null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingTop: space.sm },
  tile: { borderRadius: radius.md, overflow: 'hidden' },
});
