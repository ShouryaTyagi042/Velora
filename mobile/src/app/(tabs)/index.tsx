import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { RefreshControl, ScrollView, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';

import { getContinue, listActors, listMedia } from '@/api/media';
import { useMediaFolder } from '@/auth/useMediaFolder';
import { ActorCarousel, ActorRowSkeleton } from '@/components/ActorCard';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView } from '@/components/ErrorView';
import { IconButton } from '@/components/IconButton';
import { MediaCarousel } from '@/components/MediaCarousel';
import { Skeleton } from '@/components/Skeleton';
import { Hero, HeroSkeleton, useHeroHeight } from '@/home/Hero';
import { HomeBar, useHomeBarHeight } from '@/home/HomeBar';
import { useFeatured } from '@/home/useFeatured';
import { useSomeActors } from '@/home/useSomeActors';
import { useActive } from '@/hooks/useActive';
import { useActorClips } from '@/hooks/useActorClips';
import { useAsync } from '@/hooks/useAsync';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { PreviewProvider, usePreview } from '@/preview/PreviewProvider';
import { space, useColors, useGutter, useReduceMotion, useTabInset } from '@/theme/theme';

const RECENT = 12;

export default function Home() {
  return (
    <PreviewProvider>
      <HomeScreen />
    </PreviewProvider>
  );
}

function HomeScreen() {
  const c = useColors();
  const folder = useMediaFolder();
  const gutter = useGutter();
  const tabInset = useTabInset();
  const barHeight = useHomeBarHeight();
  const heroHeight = useHeroHeight();
  const window = useWindowDimensions().height;
  const active = useActive();
  const reduce = useReduceMotion();
  const preview = usePreview();
  const { featured, pending, shuffle } = useFeatured();
  const { clips, refetch: refetchClips } = useActorClips();
  // Who there is, recently added (sorted and limited by the server, on an index), plus Continue.
  const home = useAsync(async (signal) => {
    const [people, videos, comics, cont] = await Promise.all([
      listActors({ signal }),
      listMedia({ kind: 'video', sort: 'recent', limit: RECENT }, { signal }),
      listMedia({ kind: 'comic', sort: 'recent', limit: RECENT }, { signal }),
      getContinue({ signal }),
    ]);
    return { people: people.items, videos: videos.items, comics: comics.items, ...cont };
  }, []);
  const { state, refetch } = home;
  const actors = useSomeActors(state.data?.people);
  // Progress changes while the player is open; refresh when Home comes back into view.
  useRefetchOnReturn(refetch);

  // Pulling down also picks another film and other actors; coming back to Home does not.
  const refresh = () => {
    preview?.stop();
    shuffle();
    actors.shuffle();
    refetchClips();
    home.refresh();
  };

  // What the page is scrolled to. Kept as the three answers that matter, so scrolling renders
  // nothing until one of them changes.
  const [at, setAt] = useState({ bar: false, hero: true, actors: true });
  const actorsBox = useRef({ y: 0, height: 0 });
  const look = (y: number) => {
    const { y: top, height } = actorsBox.current;
    const next = {
      bar: y > heroHeight * 0.45,
      hero: y < heroHeight - barHeight,
      actors: height === 0 || (top < y + window - tabInset && top + height > y + barHeight),
    };
    if (next.bar !== at.bar || next.hero !== at.hero || next.actors !== at.actors) setAt(next);
  };

  const data = state.data;
  const failed = state.status === 'error' && !data;
  const empty = data && data.videos.length === 0 && data.comics.length === 0;
  const film = !failed && !empty && (featured !== undefined || pending);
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
          detail={`Put videos in ${folder}movies/<actor>/ and comics in ${folder}comics/<title>/ in the server's library, then rescan.`}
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
        onScroll={(e) => look(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={32}
        refreshControl={
          <RefreshControl refreshing={home.refreshing} onRefresh={refresh} progressViewOffset={barHeight} />
        }>
        {featured ? (
          <Hero key={featured.clipUrl} item={featured} active={active && at.hero} onShuffle={shuffle} />
        ) : (
          pending && <HeroSkeleton />
        )}
        {data ? (
          <>
            {data.people.length > 0 && (
              <View onLayout={(e) => (actorsBox.current = e.nativeEvent.layout)}>
                <ActorCarousel
                  key={actors.pick} // from the start of the row again
                  title="Explore actors"
                  actors={actors.some}
                  trailing={
                    data.people.length > 1 && (
                      <IconButton
                        icon="shuffle"
                        label="Show other actors"
                        onPress={actors.shuffle}
                        color={c.textMuted}
                      />
                    )
                  }
                  action={{ title: 'See all', onPress: () => router.push('/actors') }}
                  clips={clips}
                  live={active && at.actors && !reduce}
                />
              </View>
            )}
            {data.watching.length > 0 && <MediaCarousel title="Continue watching" items={data.watching} resume />}
            {data.videos.length > 0 && (
              <MediaCarousel
                title="Recently added"
                items={data.videos}
                action={{ title: 'All videos', onPress: () => router.navigate('/videos') }}
              />
            )}
            {data.reading.length > 0 && <MediaCarousel title="Continue reading" items={data.reading} resume />}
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
      <HomeBar solid={solid} onRefresh={refresh} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { gap: space.xl },
  skeleton: { gap: space.lg },
  skeletonRow: { flexDirection: 'row', gap: space.md, overflow: 'hidden' },
});
