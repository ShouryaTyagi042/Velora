import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeInLeft,
  FadeInRight,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  getContinue,
  listActors,
  listMedia,
  listSeries,
  type ListKind,
  type ListOptions,
  type Media,
} from '@/api/media';
import { useMediaFolder } from '@/auth/useMediaFolder';
import { ActorCarousel, ActorRowSkeleton } from '@/components/ActorCard';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView } from '@/components/ErrorView';
import { IconButton } from '@/components/IconButton';
import { MediaCarousel } from '@/components/MediaCarousel';
import { Skeleton } from '@/components/Skeleton';
import { FilmCard } from '@/home/FilmCard';
import { Hero, HeroSkeleton, useHeroHeight } from '@/home/Hero';
import { HomeBar, useHomeBarHeight } from '@/home/HomeBar';
import { useFeatured } from '@/home/useFeatured';
import { TagsPage } from '@/home/TagsPage';
import { newest, useSomeActors } from '@/home/useSomeActors';
import { HOME_VIEWS, type HomeView } from '@/home/views';
import { useActive } from '@/hooks/useActive';
import { useActorClips } from '@/hooks/useActorClips';
import { useAsync } from '@/hooks/useAsync';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { Collection } from '@/library/Collection';
import { LiveScreen, useLive } from '@/live/Live';
import { useMarks } from '@/marks';
import { usePreview } from '@/preview/PreviewProvider';
import { openActors } from '@/nav';
import { motion, space, useColors, useGutter, useReduceMotion, useTabInset } from '@/theme/theme';

const RECENT = 12;

/**
 * One saved row: asked for by kind, so a lot of saved videos can't push the comics out of a shared
 * page. Empty when it fails too: a server from before there were lists must not cost the rest of Home.
 */
const saved = (list: ListOptions['list'], kind: ListKind, signal: AbortSignal): Promise<Media[]> =>
  listMedia({ list, kind, sort: 'saved', limit: 2 * RECENT }, { signal }).then(
    (l) => l.items,
    () => [],
  );

/** Which way the tabs were moved along, so a page comes in from the side it is on. */
const place = (v: HomeView) => HOME_VIEWS.findIndex((x) => x.value === v);
const SHIFT = 24;

/** Home itself, kept as it was left while one of the user's own collections is in front of it. */
export default function Home() {
  const c = useColors();
  const reduce = useReduceMotion();
  const [{ view, from }, setViews] = useState<{ view: HomeView; from: HomeView }>({ view: 'home', from: 'home' });
  const home = view === 'home';
  // Home stays mounted while hidden; it fades back in from the left, where its tab is.
  const back = useSharedValue(1);
  const look = useAnimatedStyle(() => ({
    opacity: back.get(),
    transform: [{ translateX: (back.get() - 1) * SHIFT }],
  }));
  const onView = (to: HomeView) => {
    if (to === view) return;
    if (view === 'home') back.set(0);
    setViews({ view: to, from: view });
  };
  useEffect(() => {
    if (home) back.set(withTiming(1, { duration: reduce ? 0 : motion.normal, easing: Easing.out(Easing.cubic) }));
  }, [home, back, reduce]);
  const enter = (place(view) > place(from) ? FadeInRight : FadeInLeft)
    .duration(motion.normal)
    .easing(Easing.out(Easing.cubic));
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <Animated.View style={[home ? styles.page : styles.hidden, look]}>
        <LiveScreen shown={home}>
          <HomeScreen shown={home} view={view} onView={onView} />
        </LiveScreen>
      </Animated.View>
      {!home && (
        <>
          <Animated.View key={view} style={styles.page} entering={reduce ? undefined : enter}>
            <LiveScreen>
              <Own view={view} onView={onView} />
            </LiveScreen>
          </Animated.View>
          {/* Outside the page that changes, so the line can slide from tab to tab. */}
          <HomeBar solid view={view} from={from} onView={onView} />
        </>
      )}
    </View>
  );
}

function Own({ view, onView }: { view: Exclude<HomeView, 'home'>; onView: (v: HomeView) => void }) {
  const barHeight = useHomeBarHeight();
  const tabInset = useTabInset();
  const favorites = view === 'favorites';
  return (
    <View style={[styles.page, { paddingTop: barHeight }]}>
      {view === 'tags' ? (
        <TagsPage />
      ) : (
        <Collection
          of={{ list: view }}
          bottomInset={tabInset}
          empty={
            <EmptyView
              icon={favorites ? 'favorite' : 'later'}
              title={favorites ? 'No favourites yet' : 'Nothing saved for later'}
              detail={`Press ${favorites ? 'Favourite' : 'Watch later'} on a video, a comic or a short to keep it here.`}
            />
          }
        />
      )}
    </View>
  );
}

function HomeScreen({ shown, view, onView }: { shown: boolean; view: HomeView; onView: (v: HomeView) => void }) {
  const c = useColors();
  const folder = useMediaFolder();
  const gutter = useGutter();
  const tabInset = useTabInset();
  const barHeight = useHomeBarHeight();
  const heroHeight = useHeroHeight();
  const active = useActive() && shown;
  const lists = useLive();
  const preview = usePreview();
  const films = useFeatured();
  const { top, card, pending } = films;
  const anime = useFeatured('anime');
  const { clips, refetch: refetchClips } = useActorClips();
  const { clips: seriesClips, refetch: refetchSeriesClips } = useActorClips('series');
  // Who there is, recently added (sorted and limited by the server, on an index), plus Continue.
  const home = useAsync(async (signal) => {
    const [people, series, videos, comics, cont, favorites, later, favoriteComics, laterComics] = await Promise.all([
      listActors({ signal }),
      listSeries({ signal }),
      listMedia({ kind: 'video', sort: 'recent', limit: RECENT }, { signal }),
      listMedia({ kind: 'comic', sort: 'recent', limit: RECENT }, { signal }),
      getContinue({ signal }),
      saved('favorites', 'video,anime', signal),
      saved('watch-later', 'video,anime', signal),
      saved('favorites', 'comic', signal),
      saved('watch-later', 'comic', signal),
    ]);
    return {
      people: people.items,
      series: series.items,
      newActors: newest(people.items),
      videos: videos.items,
      comics: comics.items,
      saved: { favorites, later, favoriteComics, laterComics },
      ...cont,
    };
  }, []);
  const { state, refetch } = home;
  const actors = useSomeActors(state.data?.people);
  const series = useSomeActors(state.data?.series);
  // Progress changes while the player is open; refresh when Home comes back into view.
  useRefetchOnReturn(refetch);

  // Pulling down also picks other films and other actors; coming back to Home does not.
  const refresh = () => {
    preview?.stop();
    films.refetch();
    anime.refetch();
    actors.shuffle();
    series.shuffle();
    refetchClips();
    refetchSeriesClips();
    home.refresh();
  };

  const shuffle = (another: () => void) => {
    lists?.letGo(); // or the new one would wait, still, for a row that was scrolled by hand
    another();
  };

  // What the page is scrolled to. Kept as the answers that matter, so scrolling renders nothing
  // until one of them changes.
  const [at, setAt] = useState({ bar: false, hero: true, card: false, anime: false });
  const page = useRef({ y: 0, card: { y: Infinity, height: 0 }, anime: { y: Infinity, height: 0 } });
  const bottom = useWindowDimensions().height - tabInset;
  const look = (change: Partial<typeof page.current>) => {
    Object.assign(page.current, change);
    const { y, card, anime } = page.current;
    const inView = (box: typeof card) => {
      const middle = box.y + box.height / 2 - y;
      return middle > barHeight && middle < bottom;
    };
    const next = {
      bar: y > heroHeight * 0.45,
      hero: y < heroHeight - barHeight,
      card: inView(card),
      anime: inView(anime) && !inView(card), // one of the two at a time
    };
    if (next.bar !== at.bar || next.hero !== at.hero || next.card !== at.card || next.anime !== at.anime) setAt(next);
  };

  const data = state.data;
  const marks = useMarks();
  // Taken off the list since Home loaded.
  const rowOf = (mark: 'favorite' | 'watchLater', row: keyof NonNullable<typeof data>['saved']) =>
    data?.saved[row].filter((m) => marks.get(m.id)?.[mark] !== false) ?? [];
  const savedRow = (title: string, items: Media[], view: HomeView) =>
    items.length > 0 && (
      <MediaCarousel title={title} items={items} action={{ title: 'See all', onPress: () => onView(view) }} />
    );
  const failed = state.status === 'error' && !data;
  const empty = data && data.videos.length + data.series.length + data.comics.length === 0;
  const film = !failed && !empty && (top !== undefined || pending);
  const solid = !film || at.bar;

  let body;
  if (failed)
    body = (
      <View style={[styles.page, { paddingTop: barHeight, paddingBottom: tabInset }]}>
        <ErrorView error={state.error} onRetry={refetch} />
      </View>
    );
  else if (empty)
    body = (
      <View style={[styles.page, { paddingTop: barHeight, paddingBottom: tabInset }]}>
        <EmptyView
          title="Your library is empty"
          detail={`Put videos in ${folder}movies/<actor>/, anime in ${folder}anime/<series>/ and comics in ${folder}comics/<title>/ in the server's library, then rescan.`}
          action={{ title: 'Rescan in Settings', onPress: () => router.push('/settings') }}
        />
      </View>
    );
  else
    body = (
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: film ? 0 : barHeight, paddingBottom: tabInset + space.xxl },
        ]}
        onScroll={(e) => {
          look({ y: e.nativeEvent.contentOffset.y });
          lists?.pageMoved(e);
        }}
        scrollEventThrottle={32}
        refreshControl={
          <RefreshControl refreshing={home.refreshing} onRefresh={refresh} progressViewOffset={barHeight} />
        }>
        {top ? (
          <Hero
            item={top}
            active={active && at.hero && !lists?.byHand}
            onShuffle={() => shuffle(() => films.another('top'))}
          />
        ) : (
          pending && <HeroSkeleton />
        )}
        {data ? (
          <>
            {data.people.length > 0 && (
              <ActorCarousel
                key={actors.pick} // from the start of the row again
                title="Explore actors"
                actors={actors.some}
                trailing={
                  data.people.length > 1 && (
                    <IconButton icon="shuffle" label="Show other actors" onPress={actors.shuffle} color={c.textMuted} />
                  )
                }
                action={{ title: 'See all', onPress: () => openActors('name') }}
                clips={clips}
              />
            )}
            {data.watching.length > 0 && <MediaCarousel title="Continue watching" items={data.watching} resume />}
            {savedRow('Watch later', rowOf('watchLater', 'later'), 'watch-later')}
            {data.videos.length > 0 && (
              <MediaCarousel
                title="Recently added"
                items={data.videos}
                action={{ title: 'All videos', onPress: () => router.push('/videos') }}
              />
            )}
            {card && (
              <FilmCard
                title="Something to watch"
                item={card}
                active={at.card && !!lists?.playing && !lists.byHand}
                onShuffle={() => shuffle(() => films.another('card'))}
                onLayout={(e) => look({ card: e.nativeEvent.layout })}
              />
            )}
            {data.series.length > 0 && (
              <ActorCarousel
                key={`anime ${series.pick}`} // from the start of the row again
                title="Anime"
                actors={series.some}
                trailing={
                  data.series.length > 1 && (
                    <IconButton icon="shuffle" label="Show other series" onPress={series.shuffle} color={c.textMuted} />
                  )
                }
                action={{ title: 'See all', onPress: () => openActors('name', 'series') }}
                clips={seriesClips}
              />
            )}
            {anime.top && (
              <FilmCard
                title="Anime to watch"
                item={anime.top}
                active={at.anime && !!lists?.playing && !lists.byHand}
                onShuffle={() => shuffle(() => anime.another('top'))}
                onLayout={(e) => look({ anime: e.nativeEvent.layout })}
              />
            )}
            {savedRow('Favourites', rowOf('favorite', 'favorites'), 'favorites')}
            {data.newActors.length > 0 && (
              <ActorCarousel
                title="Recently added actors"
                actors={data.newActors}
                clips={clips}
                action={{ title: 'See all', onPress: () => openActors('recent') }}
              />
            )}
            {data.reading.length > 0 && <MediaCarousel title="Continue reading" items={data.reading} resume />}
            {savedRow('Read later', rowOf('watchLater', 'laterComics'), 'watch-later')}
            {savedRow('Favourite comics', rowOf('favorite', 'favoriteComics'), 'favorites')}
            {data.comics.length > 0 && (
              <MediaCarousel
                title="New comics"
                items={data.comics}
                action={{ title: 'All comics', onPress: () => router.navigate('/comics') }}
              />
            )}
          </>
        ) : (
          <View
            style={[styles.skeleton, { paddingHorizontal: gutter }]}
            accessibilityLabel="Loading"
            accessibilityRole="progressbar">
            <Skeleton width={160} height={22} />
            <ActorRowSkeleton />
            <Skeleton width={180} height={22} />
            <View style={styles.skeletonRow}>
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} width={236} aspectRatio={16 / 9} />
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    );

  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      {active && !solid && <StatusBar barStyle="light-content" />}
      {body}
      <HomeBar solid={solid} view={view} onView={onView} onRefresh={refresh} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  hidden: { display: 'none' },
  content: { gap: space.xl },
  skeleton: { gap: space.lg },
  skeletonRow: { flexDirection: 'row', gap: space.md, overflow: 'hidden' },
});
