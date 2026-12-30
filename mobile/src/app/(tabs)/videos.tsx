import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useMediaFolder } from '@/auth/useMediaFolder';
import { Button } from '@/components/Button';
import { EmptyView } from '@/components/EmptyView';
import { LayoutMenu } from '@/components/LayoutMenu';
import { MediaGrid } from '@/components/MediaGrid';
import { Screen } from '@/components/Screen';
import { SortMenu } from '@/components/SortMenu';
import { usePagedList } from '@/hooks/usePagedList';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { VIDEO_SORTS } from '@/library/sorts';
import { useRescan } from '@/library/useRescan';
import { PreviewProvider } from '@/preview/PreviewProvider';
import { useSettings } from '@/settings/settings';
import { space, useGutter, useTabInset } from '@/theme/theme';

export default function VideosRoute() {
  // Before actors had pages, this list filtered by one: old links still lead to the right place.
  const { actor } = useLocalSearchParams<{ actor?: string }>();
  if (actor) return <Redirect href={{ pathname: '/actor/[name]', params: { name: actor } }} />;
  return (
    <PreviewProvider>
      <Videos />
    </PreviewProvider>
  );
}

function Videos() {
  const folder = useMediaFolder();
  const gutter = useGutter();
  const tabInset = useTabInset();
  const { librarySort, setLibrarySort, videoLayout, setVideoLayout } = useSettings();
  const list = usePagedList({ kind: 'video', sort: librarySort });
  useRefetchOnReturn(list.refetch);
  const rescan = useRescan(list.refetch);
  return (
    <Screen title="Videos" detail={list.total ? list.total.toLocaleString() : undefined} trailing={rescan.button}>
      <View style={[styles.bar, { paddingLeft: gutter, paddingRight: gutter - space.md }]}>
        <SortMenu value={librarySort} options={VIDEO_SORTS} onChange={setLibrarySort} />
        <View style={styles.end}>
          <Button title="By actor" variant="quiet" onPress={() => router.push('/actors')} />
          <LayoutMenu value={videoLayout} onChange={setVideoLayout} />
        </View>
      </View>
      <MediaGrid
        kind="video"
        layout={videoLayout}
        list={list}
        bottomInset={tabInset}
        header={rescan.status}
        refreshControl={rescan.control}
        empty={
          <EmptyView
            icon="video"
            title="No videos yet"
            detail={`Put films in ${folder}movies/<actor>/ in the server's library, then rescan.`}
            action={{ title: 'Rescan', onPress: rescan.scan }}
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  end: { flexDirection: 'row', alignItems: 'center' },
});
