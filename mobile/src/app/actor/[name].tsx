import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActorPortrait } from '@/components/ActorPortrait';
import { BackButton } from '@/components/BackButton';
import { CoverButton, CoverHero } from '@/components/CoverHero';
import { EmptyView } from '@/components/EmptyView';
import { LayoutMenu } from '@/components/LayoutMenu';
import { MediaGrid } from '@/components/MediaGrid';
import { PortraitSheet } from '@/components/PortraitSheet';
import { SortMenu } from '@/components/SortMenu';
import { formatDuration, plural } from '@/format';
import { useActors } from '@/hooks/useActors';
import { useCover } from '@/hooks/useCover';
import { usePagedList } from '@/hooks/usePagedList';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { VIDEO_SORTS } from '@/library/sorts';
import { LiveScreen } from '@/live/Live';
import { useTopPicture } from '@/live/useTopPicture';
import { close } from '@/nav';
import { useSettings } from '@/settings/settings';
import { space, useColors, useGutter } from '@/theme/theme';

/** Someone: their picture, playing, and every video they are in. */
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
  const { from, film } = useCover(actor.portrait);
  const top = useTopPicture(film, choosing);
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <MediaGrid
        kind="video"
        layout={videoLayout}
        list={list}
        on={name}
        rail={false}
        bottomInset={insets.bottom}
        still={top.still}
        onScrolled={top.onScrolled}
        header={
          <View>
            <View onLayout={top.onLayout}>
              <CoverHero
                title={name}
                facts={[
                  list.total !== undefined && plural(list.total, 'video'),
                  actor.durationMs > 0 && `${formatDuration(actor.durationMs, true)} in all`,
                ]}
                from={from}
                playing={top.playing}
                upright
                picture={(style, over) => (
                  <ActorPortrait actor={actor} size="page" style={style}>
                    {over}
                  </ActorPortrait>
                )}
              />
            </View>
            {(list.total ?? 0) > 1 && (
              <View style={[styles.bar, { paddingLeft: gutter, paddingRight: gutter - space.md }]}>
                <SortMenu value={librarySort} options={VIDEO_SORTS} onChange={setLibrarySort} />
                <LayoutMenu
                  value={videoLayout}
                  onChange={(to) => {
                    setVideoLayout(to);
                    top.toTop();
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
      {actor.videoCount > 0 && <CoverButton label={`Choose the video for ${name}`} onPress={() => setChoosing(true)} />}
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
  bar: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.md, marginBottom: -space.md },
});
