import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getMedia, type Actor, type Media } from '@/api/media';
import { ActorPortrait } from '@/components/ActorPortrait';
import { BackButton } from '@/components/BackButton';
import { EmptyView } from '@/components/EmptyView';
import { IconButton } from '@/components/IconButton';
import { LayoutMenu } from '@/components/LayoutMenu';
import { MediaGrid } from '@/components/MediaGrid';
import { hasClips, MediaLoop } from '@/components/MediaLoop';
import { MetaRow } from '@/components/MetaRow';
import { PortraitSheet } from '@/components/PortraitSheet';
import { SortMenu } from '@/components/SortMenu';
import { Text } from '@/components/Text';
import { formatDuration, plural } from '@/format';
import { useActors } from '@/hooks/useActors';
import { useAsync } from '@/hooks/useAsync';
import { usePagedList } from '@/hooks/usePagedList';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { VIDEO_SORTS } from '@/library/sorts';
import { close, playVideo } from '@/nav';
import { LiveScreen, useLive } from '@/live/Live';
import { useSettings } from '@/settings/settings';
import { fadeInto, hitTarget, palette, radius, scrim, space, useColors, useGutter, useWide } from '@/theme/theme';

/** The video an actor's picture comes from, once it is known to have clips to play. */
function usePortraitFilm(actor: Actor) {
  const id = actor.portrait?.mediaId;
  const { state } = useAsync(
    async (signal) => (id ? getMedia(id, { signal }) : undefined),
    [id, actor.portrait?.version],
  );
  const film = state.data;
  return film && film.id === id && hasClips(film) ? film : undefined;
}

type HeroProps = {
  actor: Actor;
  count?: number;
  /** Playing over the picture, which is from the same video. */
  film?: Media;
};

/** Who they are: their picture across the top of a phone, upright beside the name on a desktop. */
function Hero({ actor, count, film }: HeroProps) {
  const c = useColors();
  const wide = useWide();
  const gutter = useGutter();
  const insets = useSafeAreaInsets();
  const words = (
    <View style={styles.words}>
      <Text variant="display" accessibilityRole="header" numberOfLines={2} style={wide && styles.big}>
        {actor.name}
      </Text>
      <MetaRow
        facts={[
          count !== undefined && plural(count, 'video'),
          actor.durationMs > 0 && `${formatDuration(actor.durationMs, true)} in all`,
        ]}
      />
    </View>
  );
  // Pressing it opens the video that is playing on it.
  const id = actor.portrait?.mediaId;
  const picture = (style: StyleProp<ViewStyle>) => (
    <Pressable
      disabled={!id}
      accessibilityRole="button"
      accessibilityLabel={film ? `Play ${film.title}` : `Play the video ${actor.name}’s picture is from`}
      onPress={() => id && playVideo(id)}
      style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
      <ActorPortrait actor={actor} size="page" style={style}>
        {film && <MediaLoop key={film.id} media={film} />}
      </ActorPortrait>
    </Pressable>
  );
  if (wide)
    return (
      <View style={[styles.beside, { paddingHorizontal: gutter, paddingTop: insets.top + hitTarget + space.xxl }]}>
        {picture(styles.upright)}
        {words}
      </View>
    );
  return (
    <View>
      {picture(styles.across)}
      <View style={[styles.fade, { backgroundImage: fadeInto(c.bg) }]} pointerEvents="none" />
      <View style={[styles.over, { paddingHorizontal: gutter }]} pointerEvents="none">
        {words}
      </View>
    </View>
  );
}

function ActorPage({ name }: { name: string }) {
  const c = useColors();
  const gutter = useGutter();
  const insets = useSafeAreaInsets();
  const { librarySort, setLibrarySort, videoLayout, setVideoLayout } = useSettings();
  const people = useActors();
  const [choosing, setChoosing] = useState(false);
  const list = usePagedList({ kind: 'video', actor: name, sort: librarySort });
  useRefetchOnReturn(list.refetch);
  const actor = people.actors?.find((a) => a.name === name) ?? { name, videoCount: 0, durationMs: 0 };
  const film = usePortraitFilm(actor);
  const live = useLive();
  // The top of the page plays until half of it has scrolled away, then the cards do.
  const heroHeight = useRef(0);
  const [atTop, setAtTop] = useState(true);
  const heroPlays = !!film && atTop;
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <MediaGrid
        kind="video"
        layout={videoLayout}
        list={list}
        on={name}
        rail={false}
        bottomInset={insets.bottom}
        still={heroPlays}
        onScrolled={(y) => setAtTop(y < heroHeight.current / 2)}
        header={
          <View>
            <View onLayout={(e) => void (heroHeight.current = e.nativeEvent.layout.height)}>
              <Hero
                actor={actor}
                count={list.total}
                film={heroPlays && live?.playing && !choosing ? film : undefined}
              />
            </View>
            {(list.total ?? 0) > 1 && (
              <View style={[styles.bar, { paddingLeft: gutter, paddingRight: gutter - space.md }]}>
                <SortMenu value={librarySort} options={VIDEO_SORTS} onChange={setLibrarySort} />
                <LayoutMenu
                  value={videoLayout}
                  onChange={(to) => {
                    setVideoLayout(to);
                    setAtTop(true); // another layout starts from the top
                  }}
                />
              </View>
            )}
          </View>
        }
        empty={
          <EmptyView
            title="No videos"
            detail={`Nothing in your library has ${name} in it now. Their folder may have been renamed.`}
            action={{ title: 'Go back', onPress: close }}
          />
        }
      />
      <BackButton />
      {actor.videoCount > 0 && (
        <View style={[styles.picture, { top: insets.top + space.sm }]}>
          <IconButton
            icon="picture"
            label={`Choose the video for ${name}`}
            onPress={() => setChoosing(true)}
            color={palette.dark.text}
          />
        </View>
      )}
      {choosing && <PortraitSheet actor={actor} onChange={people.refetch} onClose={() => setChoosing(false)} />}
    </View>
  );
}

export default function ActorRoute() {
  const { name } = useLocalSearchParams<{ name: string }>();
  return (
    <LiveScreen>
      <ActorPage key={name} name={name} />
    </LiveScreen>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  picture: { position: 'absolute', right: space.md, borderRadius: radius.pill, backgroundColor: scrim.badge },
  across: { width: '100%', aspectRatio: 1.1, borderRadius: 0 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  over: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  beside: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xxl, paddingBottom: space.lg },
  upright: { width: 240, aspectRatio: 3 / 4 },
  words: { flexShrink: 1, gap: space.xs },
  big: { fontSize: 52, lineHeight: 58, letterSpacing: -1.6 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.md, marginBottom: -space.md },
});
