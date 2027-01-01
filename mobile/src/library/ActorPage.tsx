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
import type { MediaSort, SortOrder } from '@/api/media';
import { WORDS, type Filing } from '@/library/kinds';
import { VIDEO_SORTS } from '@/library/sorts';
import { LiveScreen } from '@/live/Live';
import { useTopPicture } from '@/live/useTopPicture';
import { close } from '@/nav';
import { useSettings } from '@/settings/settings';
import { space, useColors, useGutter } from '@/theme/theme';

import { ActorProfile } from './ActorProfile';

type Props = { name: string; filing: Filing };

/** Someone, or a series: their picture, playing, and every video there is of them. */
export function ActorPage(props: Props) {
  return (
    <LiveScreen>
      <Page key={props.name} {...props} />
    </LiveScreen>
  );
}

function Page({ name, filing }: Props) {
  const words = WORDS[filing];
  const c = useColors();
  const gutter = useGutter();
  const insets = useSafeAreaInsets();
  const { librarySort, librarySortOrder, setLibrarySort, videoLayout, setVideoLayout } = useSettings();
  // Episodes are watched in order; which other videos come first is the user's own habit.
  const [episodes, setEpisodes] = useState<{ sort: MediaSort; order?: SortOrder }>({ sort: 'title' });
  const series = filing === 'series';
  const sort = series ? episodes.sort : librarySort;
  const order = series ? episodes.order : librarySortOrder;
  const chooseSort = (s: MediaSort, o: SortOrder) =>
    series ? setEpisodes({ sort: s, order: o }) : setLibrarySort(s, o);
  const people = useActors(filing);
  const [choosing, setChoosing] = useState(false);
  const [profile, setProfile] = useState(false);
  const list = usePagedList({ kind: words.kind, actor: name, sort, order });
  useRefetchOnReturn(list.refetch);
  const actor = people.actors?.find((a) => a.name === name) ?? {
    name,
    videoCount: 0,
    durationMs: 0,
    series: filing === 'series',
  };
  const { from, film } = useCover(actor.portrait);
  const top = useTopPicture(film, choosing || profile);
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <MediaGrid
        kind="video"
        layout={videoLayout}
        layoutMenu={
          (list.total ?? 0) > 1
            ? {
                value: videoLayout,
                onChange: (to) => {
                  setVideoLayout(to);
                  top.toTop();
                },
              }
            : undefined
        }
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
                  list.total !== undefined && plural(list.total, words.video),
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
                <SortMenu value={sort} order={order} options={VIDEO_SORTS} onChange={chooseSort} />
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
            title={`No ${words.video}s`}
            detail={`Nothing in your library has ${name} ${filing === 'series' ? 'as its series' : 'in it'} now. The folder may have been renamed.`}
            action={{ title: 'Go back', onPress: close }}
          />
        }
      />
      <BackButton />
      {actor.videoCount > 0 && (
        <CoverButton
          label={`${name}: Favourites, Watch later and the cover video`}
          onPress={() => setProfile(true)}
          picture={(style) => <ActorPortrait actor={actor} size="tile" style={style} />}
        />
      )}
      {profile && (
        <ActorProfile
          actor={actor}
          filing={filing}
          onChooseCover={() => {
            setProfile(false);
            setChoosing(true);
          }}
          onClose={() => setProfile(false)}
        />
      )}
      {choosing && <PortraitSheet actor={actor} onChange={people.refetch} onClose={() => setChoosing(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.md, marginBottom: -space.md },
});
