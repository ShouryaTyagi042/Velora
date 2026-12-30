import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { listMedia, type Media } from '@/api/media';
import { useBinned } from '@/binned';
import { ActorCarousel, ActorRowSkeleton } from '@/components/ActorCard';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView } from '@/components/ErrorView';
import { MediaCard } from '@/components/MediaCard';
import { MediaCarousel } from '@/components/MediaCarousel';
import { Screen } from '@/components/Screen';
import { SearchInput } from '@/components/SearchInput';
import { SectionHeader } from '@/components/SectionHeader';
import { CardGridSkeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { useActors } from '@/hooks/useActors';
import { useAsync } from '@/hooks/useAsync';
import { useDebounced } from '@/hooks/useDebounced';
import { PreviewProvider } from '@/preview/PreviewProvider';
import { space, useGrid, useGutter, useTabInset } from '@/theme/theme';

const LIMIT = 60;

/** Before a word is typed: ways in. */
function Browse() {
  const gutter = useGutter();
  const binned = useBinned();
  const { actors, state, refetch } = useActors();
  const recent = useAsync(
    async (signal) => {
      const [videos, comics] = await Promise.all([
        listMedia({ kind: 'video', sort: 'recent', limit: 12 }, { signal }),
        listMedia({ kind: 'comic', sort: 'recent', limit: 12 }, { signal }),
      ]);
      return { videos: videos.items, comics: comics.items };
    },
    [binned.restores],
  );
  if (state.status === 'error' && !actors) return <ErrorView error={state.error} onRetry={refetch} />;
  if (!actors)
    return (
      <View style={{ paddingHorizontal: gutter }}>
        <ActorRowSkeleton />
      </View>
    );
  const videos = recent.state.data?.videos.filter((m) => !binned.ids.has(m.id)) ?? [];
  const comics = recent.state.data?.comics ?? [];
  if (recent.state.data && actors.length + videos.length + comics.length === 0)
    return (
      <EmptyView
        icon="search"
        title="Nothing to search yet"
        detail="Titles and actors turn up here after the first scan."
      />
    );
  return (
    <>
      {actors.length > 0 && (
        <ActorCarousel
          title="Browse actors"
          actors={actors}
          action={{ title: 'See all', onPress: () => router.push('/actors') }}
        />
      )}
      {videos.length > 0 && <MediaCarousel title="Recently added" items={videos} />}
      {comics.length > 0 && <MediaCarousel title="Comics" items={comics} />}
    </>
  );
}

function Results({ title, items, minCard }: { title: string; items: Media[]; minCard: number }) {
  const { cardWidth, gap, gutter } = useGrid(minCard);
  if (items.length === 0) return null;
  return (
    <View>
      <SectionHeader title={title} />
      <View style={[styles.wrap, { columnGap: gap, paddingHorizontal: gutter }]}>
        {items.map((m) => (
          <MediaCard key={m.id} media={m} width={cardWidth} />
        ))}
      </View>
    </View>
  );
}

/** Titles come from the server as you type; actors are few enough to match here. */
export default function Search() {
  const gutter = useGutter();
  const tabInset = useTabInset();
  const grid = useGrid(250);
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 250);
  const binned = useBinned();
  const { actors } = useActors();
  const { state, refetch } = useAsync(
    async (signal) => ({
      q,
      ...(q ? await listMedia({ q, sort: 'recent', limit: LIMIT }, { signal }) : { items: [], nextCursor: undefined }),
    }),
    [q, binned.restores],
  );
  const people = actors?.filter((a) => a.name.toLowerCase().includes(q.toLowerCase())) ?? [];
  const found = state.data?.q === q ? state.data.items.filter((m) => !binned.ids.has(m.id)) : undefined;

  let body: ReactNode;
  if (!q) body = <Browse />;
  else if (state.status === 'error' && !found) body = <ErrorView error={state.error} onRetry={refetch} />;
  else if (!found) body = <CardGridSkeleton {...grid} aspect={16 / 9} />;
  else if (people.length + found.length === 0)
    body = (
      <EmptyView
        icon="search"
        title={`Nothing called “${q}”`}
        detail="Check the spelling, or rescan if you just added it."
      />
    );
  else
    body = (
      <>
        {people.length > 0 && <ActorCarousel title="Actors" actors={people} />}
        <Results title="Videos" items={found.filter((m) => m.kind === 'video')} minCard={250} />
        <Results title="Comics" items={found.filter((m) => m.kind === 'comic')} minCard={150} />
        {!!state.data?.nextCursor && (
          <Text variant="meta" muted style={styles.more}>
            These are the newest {LIMIT}. Type more to narrow it down.
          </Text>
        )}
      </>
    );

  return (
    <PreviewProvider>
      <Screen title="Search">
        <View style={{ paddingHorizontal: gutter, paddingBottom: space.md }}>
          <SearchInput value={text} onChange={setText} placeholder="Titles and actors" />
        </View>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: tabInset + space.xxl }]}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled">
          {body}
        </ScrollView>
      </Screen>
    </PreviewProvider>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.xl, flexGrow: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xl },
  more: { textAlign: 'center' },
});
