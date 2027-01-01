import { useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { listMedia, type Actor, type Media } from '@/api/media';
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
import { TagLinks } from '@/components/TagLinks';
import { Text } from '@/components/Text';
import { MAX_LIVE, useActorClips } from '@/hooks/useActorClips';
import { useActors } from '@/hooks/useActors';
import { useAsync } from '@/hooks/useAsync';
import { useDebounced } from '@/hooks/useDebounced';
import { useTags } from '@/hooks/useTags';
import { listKindOf } from '@/library/kinds';
import { matching } from '@/library/match';
import { LiveScreen, useLive, useLiveList, type Box } from '@/live/Live';
import { openActors } from '@/nav';
import { space, useGrid, useGutter, useTabInset } from '@/theme/theme';

const LIMIT = 60;
/** A row to scroll sideways through; the Actors tab has everyone. */
const PEOPLE = 20;

function Tags({ names }: { names: string[] }) {
  const gutter = useGutter();
  if (names.length === 0) return null;
  return (
    <View>
      <SectionHeader title="Tags" />
      <View style={{ paddingHorizontal: gutter }}>
        <TagLinks names={names} />
      </View>
    </View>
  );
}

/** Before a word is typed: ways in. */
function Browse() {
  const gutter = useGutter();
  const binned = useBinned();
  const { actors, state, refetch } = useActors();
  const { clips } = useActorClips();
  const { actors: series } = useActors('series');
  const { clips: seriesClips } = useActorClips('series');
  const { tags } = useTags();
  const busiest = (of?: Actor[]) => [...(of ?? [])].sort((a, b) => b.videoCount - a.videoCount).slice(0, PEOPLE);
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
  if (recent.state.data && actors.length + (series?.length ?? 0) + videos.length + comics.length === 0)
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
          actors={busiest(actors)}
          clips={clips}
          action={{ title: 'See all', onPress: () => openActors('name') }}
        />
      )}
      {!!series?.length && (
        <ActorCarousel
          title="Browse anime"
          actors={busiest(series)}
          clips={seriesClips}
          action={{ title: 'See all', onPress: () => openActors('name', 'series') }}
        />
      )}
      <Tags names={tags?.map((t) => t.name) ?? []} />
      {videos.length > 0 && <MediaCarousel title="Recently added" items={videos} />}
      {comics.length > 0 && <MediaCarousel title="Comics" items={comics} />}
    </>
  );
}

function Results({ title, items, minCard }: { title: string; items: Media[]; minCard: number }) {
  const { columns, cardWidth, gap, gutter } = useGrid(minCard);
  if (items.length === 0) return null;
  return (
    <View>
      <SectionHeader title={title} />
      <View style={[styles.lines, { paddingHorizontal: gutter }]}>
        {Array.from({ length: Math.ceil(items.length / columns) }, (_, i) => (
          <Line
            key={i}
            id={`${title} ${i}`}
            items={items.slice(i * columns, (i + 1) * columns)}
            cardWidth={cardWidth}
            gap={gap}
          />
        ))}
      </View>
    </View>
  );
}

/** One line of results: the page is one column, and the line most in view plays. */
function Line({ id, items, cardWidth, gap }: { id: string; items: Media[]; cardWidth: number; gap: number }) {
  const box = useRef<Box>(null);
  const { live } = useLiveList(id, box);
  return (
    <View ref={box} collapsable={false} style={[styles.line, { columnGap: gap }]}>
      {items.map((m, i) => (
        <MediaCard key={m.id} media={m} width={cardWidth} live={live && i < MAX_LIVE} />
      ))}
    </View>
  );
}

export default function SearchRoute() {
  return (
    <LiveScreen>
      <Search />
    </LiveScreen>
  );
}

/** Titles come from the server as you type; actors are few enough to match here. */
function Search() {
  const gutter = useGutter();
  const tabInset = useTabInset();
  const lists = useLive();
  const { clips } = useActorClips();
  const grid = useGrid(250);
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 250);
  const binned = useBinned();
  const { actors } = useActors();
  const { actors: series } = useActors('series');
  const { clips: seriesClips } = useActorClips('series');
  const { tags } = useTags();
  const { state, refetch } = useAsync(
    async (signal) => ({
      q,
      ...(q ? await listMedia({ q, sort: 'recent', limit: LIMIT }, { signal }) : { items: [], nextCursor: undefined }),
    }),
    [q, binned.restores],
  );
  const people = matching(actors ?? [], q);
  const shows = matching(series ?? [], q);
  const named = matching(tags ?? [], q).map((t) => t.name);
  const found = state.data?.q === q ? state.data.items.filter((m) => !binned.ids.has(m.id)) : undefined;

  let body: ReactNode;
  if (!q) body = <Browse />;
  else if (state.status === 'error' && !found) body = <ErrorView error={state.error} onRetry={refetch} />;
  else if (!found) body = <CardGridSkeleton {...grid} aspect={16 / 9} />;
  else if (people.length + shows.length + named.length + found.length === 0)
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
        {people.length > 0 && <ActorCarousel title="Actors" actors={people} clips={clips} />}
        {shows.length > 0 && <ActorCarousel title="Anime" actors={shows} clips={seriesClips} />}
        <Tags names={named} />
        <Results title="Videos" items={found.filter((m) => listKindOf(m) === 'video')} minCard={250} />
        <Results title="Episodes" items={found.filter((m) => listKindOf(m) === 'anime')} minCard={250} />
        <Results title="Comics" items={found.filter((m) => m.kind === 'comic')} minCard={150} />
        {!!state.data?.nextCursor && (
          <Text variant="meta" muted style={styles.more}>
            These are the newest {LIMIT}. Type more to narrow it down.
          </Text>
        )}
      </>
    );

  return (
    <Screen title="Search">
      <View style={{ paddingHorizontal: gutter, paddingBottom: space.md }}>
        <SearchInput value={text} onChange={setText} placeholder="Titles, actors, series and tags" />
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: tabInset + space.xxl }]}
        onScroll={lists?.pageMoved}
        scrollEventThrottle={64}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled">
        {body}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.xl, flexGrow: 1 },
  lines: { rowGap: space.xl },
  line: { flexDirection: 'row' },
  more: { textAlign: 'center' },
});
