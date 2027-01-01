import { useState, type ReactElement } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import type { ListOptions, MediaSort } from '@/api/media';
import { LayoutMenu } from '@/components/LayoutMenu';
import { MediaGrid } from '@/components/MediaGrid';
import { SortMenu, type SortOption } from '@/components/SortMenu';
import { Text } from '@/components/Text';
import { TextTabs } from '@/components/TextTabs';
import { plural } from '@/format';
import { usePagedList } from '@/hooks/usePagedList';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { useSettings } from '@/settings/settings';
import { space, useGutter } from '@/theme/theme';

import { ByActor } from './ByActor';
import { COMIC_SORTS, VIDEO_SORTS } from './sorts';

/** `actor`: a row for each (of anime: each series), newest saved first in it. */
type Order = MediaSort | 'actor';

const SAVED: SortOption<Order> = { value: 'saved', label: 'Last saved' };
const ACTOR: SortOption<Order> = { value: 'actor', label: 'By actor' };
const SERIES: SortOption<Order> = { value: 'actor', label: 'By series' };

type Part = 'video' | 'anime' | 'comic';
const PARTS: { value: Part; label: string; one: string }[] = [
  { value: 'video', label: 'Videos', one: 'video' },
  { value: 'anime', label: 'Anime', one: 'episode' },
  { value: 'comic', label: 'Comics', one: 'comic' },
];

type Props = {
  /** What it holds. */
  of: Pick<ListOptions, 'list' | 'tag'>;
  /** Over it all, scrolling with it, and playing before the cards do: see useTopPicture. */
  top?: { element: ReactElement; still: boolean; onScrolled: (y: number) => void; toTop: () => void };
  empty: ReactElement;
  bottomInset: number;
  /** Beside the web's side navigation. */
  rail?: boolean;
};

/** Videos, anime and comics that belong together, one kind at a time. */
export function Collection({ of, top, empty, bottomInset, rail }: Props) {
  const gutter = useGutter();
  const { videoLayout, setVideoLayout, comicLayout, setComicLayout } = useSettings();
  const [sort, setSort] = useState<Order>(of.list ? 'saved' : 'recent');
  const [picked, setPicked] = useState<Part>('video');
  const grouped = sort === 'actor';
  const order = {
    sort: grouped ? 'saved' : sort,
    limit: grouped ? 200 : undefined, // all of them are needed: fewer round trips
  } as const;
  const videos = usePagedList({ ...of, kind: 'video', ...order });
  const anime = usePagedList({ ...of, kind: 'anime', ...order });
  // Comics have no length and nobody in them.
  const comicSort = sort === 'duration' || grouped ? (of.list ? 'saved' : 'recent') : sort;
  const comics = usePagedList({ ...of, kind: 'comic', sort: comicSort });
  useRefetchOnReturn(videos.refetch);
  useRefetchOnReturn(anime.refetch);
  useRefetchOnReturn(comics.refetch);

  const lists = { video: videos, anime, comic: comics };
  const parts = PARTS.filter((p) => lists[p.value].total);
  const part = parts.find((p) => p.value === picked) ?? parts[0] ?? PARTS[0];
  const kind = part.value;
  const list = lists[kind];
  const video = kind !== 'comic';
  const sorts: SortOption<Order>[] = [
    ...(of.list ? [SAVED] : []),
    ...(of.list && video ? [kind === 'anime' ? SERIES : ACTOR] : []),
    ...(video ? VIDEO_SORTS : COMIC_SORTS),
  ];
  const byActor = grouped && video;
  const refreshControl = (
    <RefreshControl
      refreshing={list.refreshing}
      onRefresh={() => {
        list.refresh();
        for (const p of PARTS) if (p.value !== kind) lists[p.value].refetch();
      }}
    />
  );
  const bar = list.total ? (
    <View style={[styles.bar, { paddingLeft: gutter, paddingRight: byActor ? gutter : gutter - space.md }]}>
      {parts.length > 1 ? (
        <TextTabs
          value={kind}
          onChange={(k) => {
            setPicked(k);
            top?.toTop(); // another grid starts from the top
          }}
          tabs={parts.map((p) => ({ value: p.value, label: `${p.label} ${lists[p.value].total}` }))}
        />
      ) : (
        <Text variant="meta" muted>
          {plural(list.total, part.one)}
        </Text>
      )}
      <View style={styles.end}>
        <SortMenu value={video ? sort : comicSort} options={sorts} onChange={setSort} />
        {!byActor && (
          <LayoutMenu
            value={video ? videoLayout : comicLayout}
            onChange={(to) => {
              (video ? setVideoLayout : setComicLayout)(to);
              top?.toTop();
            }}
          />
        )}
      </View>
    </View>
  ) : undefined;
  const header = top ? (
    <View>
      {top.element}
      {bar && <View style={styles.below}>{bar}</View>}
    </View>
  ) : (
    bar
  );
  if (byActor && list.items?.length)
    return (
      <ByActor
        key={kind}
        list={list}
        filing={kind === 'anime' ? 'series' : 'actor'}
        header={header}
        refreshControl={refreshControl}
        bottomInset={bottomInset}
      />
    );
  return (
    <MediaGrid
      key={kind}
      kind={video ? 'video' : 'comic'}
      layout={video ? videoLayout : comicLayout}
      list={list}
      rail={rail}
      bottomInset={bottomInset}
      refreshControl={refreshControl}
      header={header}
      still={top?.still}
      onScrolled={top?.onScrolled}
      empty={empty}
    />
  );
}

const styles = StyleSheet.create({
  below: { marginTop: space.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: -space.md },
  end: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginLeft: 'auto' },
});
