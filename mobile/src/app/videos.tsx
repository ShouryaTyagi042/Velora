import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMediaFolder } from '@/auth/useMediaFolder';
import { EmptyView } from '@/components/EmptyView';
import { LayoutMenu } from '@/components/LayoutMenu';
import { MediaGrid } from '@/components/MediaGrid';
import { SortMenu } from '@/components/SortMenu';
import { Text } from '@/components/Text';
import { plural } from '@/format';
import { usePagedList } from '@/hooks/usePagedList';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { WORDS, type Filing } from '@/library/kinds';
import { VIDEO_SORTS } from '@/library/sorts';
import { useRescan } from '@/library/useRescan';
import { LiveScreen } from '@/live/Live';
import { useSettings } from '@/settings/settings';
import { space, useColors, useGutter } from '@/theme/theme';

export default function VideosRoute() {
  // Before actors had pages, this list filtered by one: old links still lead to the right place.
  const { actor, of } = useLocalSearchParams<{ actor?: string; of?: Filing }>();
  if (actor) return <Redirect href={{ pathname: '/actor/[name]', params: { name: actor } }} />;
  return (
    <LiveScreen>
      {of === 'series' && <Stack.Screen options={{ title: 'All episodes' }} />}
      <Videos filing={of === 'series' ? 'series' : 'actor'} />
    </LiveScreen>
  );
}

/** All videos, or all anime. */
function Videos({ filing }: { filing: Filing }) {
  const words = WORDS[filing];
  const folder = useMediaFolder();
  const gutter = useGutter();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { librarySort, librarySortOrder, setLibrarySort, videoLayout, setVideoLayout } = useSettings();
  const list = usePagedList({ kind: words.kind, sort: librarySort, order: librarySortOrder });
  useRefetchOnReturn(list.refetch);
  const rescan = useRescan(list.refetch);
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <View style={[styles.bar, { paddingLeft: gutter, paddingRight: gutter - space.md }]}>
        <SortMenu value={librarySort} order={librarySortOrder} options={VIDEO_SORTS} onChange={setLibrarySort} />
        <View style={styles.end}>
          {!!list.total && (
            <Text variant="meta" muted>
              {plural(list.total, words.video)}
            </Text>
          )}
          {rescan.button}
          <LayoutMenu value={videoLayout} onChange={setVideoLayout} />
        </View>
      </View>
      <MediaGrid
        kind="video"
        layout={videoLayout}
        list={list}
        rail={false}
        bottomInset={insets.bottom}
        header={rescan.status}
        refreshControl={rescan.control}
        empty={
          <EmptyView
            icon="video"
            title={`No ${words.video}s yet`}
            detail={`Put them in ${folder}${words.folder} in the server's library, then rescan.`}
            action={{ title: 'Rescan', onPress: rescan.scan }}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  end: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
