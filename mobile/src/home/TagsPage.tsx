import { Image } from 'expo-image';
import { FlatList, Pressable, RefreshControl, StyleSheet } from 'react-native';

import { authedSource } from '@/api/client';
import { tagCoverUrl, type Tag } from '@/api/media';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView } from '@/components/ErrorView';
import { OnPicture } from '@/components/OnPicture';
import { CardGridSkeleton } from '@/components/Skeleton';
import { plural } from '@/format';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { useTags } from '@/hooks/useTags';
import { openTag } from '@/nav';
import { radius, space, useColors, useGrid, useTabInset } from '@/theme/theme';

const ASPECT = 4 / 3;

/** Every tag, as the newest thing that has it. */
export function TagsPage() {
  const { tags, state, refetch, refresh, refreshing } = useTags();
  useRefetchOnReturn(refetch);
  const tabInset = useTabInset();
  const { columns, cardWidth, gap, gutter } = useGrid(240);
  if (!tags)
    return state.status === 'error' ? (
      <ErrorView error={state.error} onRetry={refetch} />
    ) : (
      <CardGridSkeleton columns={columns} cardWidth={cardWidth} aspect={ASPECT} gap={gap} gutter={gutter} bare />
    );
  return (
    <FlatList
      key={columns} // a FlatList can't change its column count in place
      data={tags}
      keyExtractor={(t) => t.name}
      numColumns={columns}
      columnWrapperStyle={columns > 1 && { gap, paddingHorizontal: gutter }}
      contentContainerStyle={[styles.content, { gap, paddingBottom: tabInset + space.xxl }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      renderItem={({ item }) => <TagTile tag={item} width={cardWidth} />}
      ListEmptyComponent={
        <EmptyView
          icon="tag"
          title="No tags yet"
          detail="Press Tags on a video, a comic or a short to give it one. Everything with the same tag is found here."
        />
      }
    />
  );
}

function TagTile({ tag, width }: { tag: Tag; width: number }) {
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
      <OnPicture title={tag.name} detail={count} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: space.sm },
  tile: { borderRadius: radius.md, overflow: 'hidden' },
});
