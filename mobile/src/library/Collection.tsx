import { useState, type ReactElement } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import type { ListOptions, MediaKind, MediaSort } from '@/api/media';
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

import { COMIC_SORTS, VIDEO_SORTS } from './sorts';

const SAVED: SortOption<MediaSort> = { value: 'saved', label: 'Last saved' };

type Props = {
  /** What it holds. */
  of: Pick<ListOptions, 'list' | 'tag'>;
  empty: ReactElement;
  bottomInset: number;
  /** Beside the web's side navigation. */
  rail?: boolean;
};

/** Videos and comics that belong together: one kind at a time, since their pictures differ in shape. */
export function Collection({ of, empty, bottomInset, rail }: Props) {
  const gutter = useGutter();
  const { videoLayout, setVideoLayout, comicLayout, setComicLayout } = useSettings();
  const [sort, setSort] = useState<MediaSort>(of.list ? 'saved' : 'recent');
  const [picked, setPicked] = useState<MediaKind>('video');
  const videos = usePagedList({ ...of, kind: 'video', sort });
  const comics = usePagedList({ ...of, kind: 'comic', sort: sort === 'duration' ? 'recent' : sort });
  useRefetchOnReturn(videos.refetch);
  useRefetchOnReturn(comics.refetch);

  const both = !!videos.total && !!comics.total;
  const kind = both ? picked : comics.total ? 'comic' : 'video';
  const list = kind === 'video' ? videos : comics;
  const sorts = [...(of.list ? [SAVED] : []), ...(kind === 'video' ? VIDEO_SORTS : COMIC_SORTS)];
  return (
    <MediaGrid
      key={kind}
      kind={kind}
      layout={kind === 'video' ? videoLayout : comicLayout}
      list={list}
      rail={rail}
      bottomInset={bottomInset}
      refreshControl={
        <RefreshControl
          refreshing={list.refreshing}
          onRefresh={() => {
            list.refresh();
            (kind === 'video' ? comics : videos).refetch();
          }}
        />
      }
      header={
        list.total ? (
          <View style={[styles.bar, { paddingLeft: gutter, paddingRight: gutter - space.md }]}>
            {both ? (
              <TextTabs
                value={kind}
                onChange={setPicked}
                tabs={[
                  { value: 'video', label: `Videos ${videos.total}` },
                  { value: 'comic', label: `Comics ${comics.total}` },
                ]}
              />
            ) : (
              <Text variant="meta" muted>
                {plural(list.total, kind)}
              </Text>
            )}
            <View style={styles.end}>
              <SortMenu value={sort} options={sorts} onChange={setSort} />
              <LayoutMenu
                value={kind === 'video' ? videoLayout : comicLayout}
                onChange={kind === 'video' ? setVideoLayout : setComicLayout}
              />
            </View>
          </View>
        ) : undefined
      }
      empty={empty}
    />
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: -space.md },
  end: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginLeft: 'auto' },
});
