import { StyleSheet, View } from 'react-native';

import { getContinue } from '@/api/media';
import { useMediaFolder } from '@/auth/useMediaFolder';
import { EmptyView } from '@/components/EmptyView';
import { LayoutMenu } from '@/components/LayoutMenu';
import { MediaCarousel } from '@/components/MediaCarousel';
import { MediaGrid } from '@/components/MediaGrid';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { SortMenu } from '@/components/SortMenu';
import { useAsync } from '@/hooks/useAsync';
import { usePagedList } from '@/hooks/usePagedList';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { COMIC_SORTS } from '@/library/sorts';
import { useRescan } from '@/library/useRescan';
import { LiveScreen } from '@/live/Live';
import { useSettings } from '@/settings/settings';
import { space, useTabInset } from '@/theme/theme';

export default function ComicsRoute() {
  return (
    <LiveScreen>
      <Comics />
    </LiveScreen>
  );
}

/** The bookshelf: what is open on top, then everything. */
function Comics() {
  const folder = useMediaFolder();
  const tabInset = useTabInset();
  const { comicSort, comicSortOrder, setComicSort, comicLayout, setComicLayout } = useSettings();
  const list = usePagedList({ kind: 'comic', sort: comicSort, order: comicSortOrder });
  const open = useAsync((signal) => getContinue({ signal }), []);
  useRefetchOnReturn(list.refetch);
  useRefetchOnReturn(open.refetch);
  const rescan = useRescan(list.refetch);
  const reading = open.state.data?.reading ?? [];
  return (
    <Screen title="Comics" detail={list.total ? list.total.toLocaleString() : undefined} trailing={rescan.button}>
      <MediaGrid
        kind="comic"
        layout={comicLayout}
        layoutMenu={{ value: comicLayout, onChange: setComicLayout }}
        list={list}
        bottomInset={tabInset}
        refreshControl={rescan.control}
        header={
          <View style={styles.header}>
            {rescan.status}
            {reading.length > 0 && <MediaCarousel title="Continue reading" items={reading} resume />}
            <SectionHeader title="All comics">
              <SortMenu value={comicSort} order={comicSortOrder} options={COMIC_SORTS} onChange={setComicSort} />
              <View style={styles.end}>
                <LayoutMenu value={comicLayout} onChange={setComicLayout} />
              </View>
            </SectionHeader>
          </View>
        }
        empty={
          <EmptyView
            icon="comic"
            title="No comics yet"
            detail={`Put each comic in its own folder of page images under ${folder}comics/, then rescan.`}
            action={{ title: 'Rescan', onPress: rescan.scan }}
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.lg, marginBottom: -space.md },
  end: { marginRight: -space.md }, // the icon, not its touch target, on the margin
});
