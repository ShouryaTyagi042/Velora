import { useEffect, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View, type RefreshControlProps } from 'react-native';

import type { Media } from '@/api/media';
import { MediaCarousel } from '@/components/MediaCarousel';
import { Notice } from '@/components/Notice';
import type { usePagedList } from '@/hooks/usePagedList';
import { useLive } from '@/live/Live';
import { openActor } from '@/nav';
import type { Filing } from './kinds';
import { space, useGutter } from '@/theme/theme';

type Group = { name?: string; items: Media[] };

/** A row per actor, whoever has the most first; a video with two of them is in both. */
function groups(items: Media[]): Group[] {
  const byName = new Map<string, Media[]>();
  const nobody: Media[] = [];
  for (const m of items) {
    if (!m.actors?.length) nobody.push(m);
    for (const { name } of m.actors ?? []) byName.set(name, [...(byName.get(name) ?? []), m]);
  }
  const named = [...byName].map(([name, of]): Group => ({ name, items: of }));
  named.sort((a, b) => b.items.length - a.items.length || (a.name ?? '').localeCompare(b.name ?? ''));
  return nobody.length > 0 ? [...named, { items: nobody }] : named;
}

type Props = {
  list: ReturnType<typeof usePagedList>;
  filing: Filing;
  header?: ReactElement;
  refreshControl: ReactElement<RefreshControlProps>;
  bottomInset: number;
};

/** One of the user's lists, sorted into the people in it. */
export function ByActor({ list, filing, header, refreshControl, bottomInset }: Props) {
  const gutter = useGutter();
  const lists = useLive();
  const { items = [], hasMore, loadingMore, moreError, loadMore } = list;
  // Who has the most isn't known before everything is here.
  useEffect(() => {
    if (hasMore && !loadingMore && !moreError) void loadMore();
  }, [hasMore, loadingMore, moreError, loadMore]);
  return (
    <FlatList
      style={styles.flex}
      data={groups(items)}
      keyExtractor={(g) => g.name ?? ''}
      renderItem={({ item: g }) => (
        <MediaCarousel
          title={g.name ?? (filing === 'series' ? 'No series' : 'Nobody named')}
          items={g.items}
          on={g.name}
          action={
            g.name
              ? {
                  title: filing === 'series' ? 'See all' : 'Their page',
                  onPress: () => openActor(g.name ?? '', filing),
                }
              : undefined
          }
        />
      )}
      ListHeaderComponent={header}
      ListFooterComponent={
        moreError ? (
          <View style={{ paddingHorizontal: gutter }}>
            <Notice text="Couldn’t load the rest." action="Try again" onPress={() => void loadMore()} />
          </View>
        ) : hasMore ? (
          <ActivityIndicator />
        ) : undefined
      }
      contentContainerStyle={[styles.content, { paddingBottom: bottomInset + space.xxl }]}
      refreshControl={refreshControl}
      onScroll={lists?.pageMoved}
      scrollEventThrottle={64}
      initialNumToRender={5}
      windowSize={5}
    />
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, content: { gap: space.xl } });
