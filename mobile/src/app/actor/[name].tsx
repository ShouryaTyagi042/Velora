import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Actor } from '@/api/media';
import { ActorPortrait } from '@/components/ActorPortrait';
import { BackButton } from '@/components/BackButton';
import { EmptyView } from '@/components/EmptyView';
import { LayoutMenu } from '@/components/LayoutMenu';
import { MediaGrid } from '@/components/MediaGrid';
import { MetaRow } from '@/components/MetaRow';
import { SortMenu } from '@/components/SortMenu';
import { Text } from '@/components/Text';
import { formatDuration, plural } from '@/format';
import { useActors } from '@/hooks/useActors';
import { usePagedList } from '@/hooks/usePagedList';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { VIDEO_SORTS } from '@/library/sorts';
import { close } from '@/nav';
import { PreviewProvider } from '@/preview/PreviewProvider';
import { useSettings } from '@/settings/settings';
import { fadeInto, hitTarget, space, useColors, useGutter, useWide } from '@/theme/theme';

/** Who they are: their picture across the top of a phone, upright beside the name on a desktop. */
function Hero({ actor, count }: { actor: Actor; count?: number }) {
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
  if (wide)
    return (
      <View style={[styles.beside, { paddingHorizontal: gutter, paddingTop: insets.top + hitTarget + space.xxl }]}>
        <ActorPortrait actor={actor} size="page" style={styles.upright} />
        {words}
      </View>
    );
  return (
    <View>
      <ActorPortrait actor={actor} size="page" style={styles.across} />
      <View style={[styles.fade, { backgroundImage: fadeInto(c.bg) }]} pointerEvents="none" />
      <View style={[styles.over, { paddingHorizontal: gutter }]}>{words}</View>
    </View>
  );
}

function ActorPage({ name }: { name: string }) {
  const c = useColors();
  const gutter = useGutter();
  const insets = useSafeAreaInsets();
  const { librarySort, setLibrarySort, videoLayout, setVideoLayout } = useSettings();
  const people = useActors();
  const list = usePagedList({ kind: 'video', actor: name, sort: librarySort });
  useRefetchOnReturn(list.refetch);
  const actor = people.actors?.find((a) => a.name === name) ?? { name, videoCount: 0, durationMs: 0 };
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <MediaGrid
        kind="video"
        layout={videoLayout}
        list={list}
        on={name}
        rail={false}
        bottomInset={insets.bottom}
        header={
          <View>
            <Hero actor={actor} count={list.total} />
            {(list.total ?? 0) > 1 && (
              <View style={[styles.bar, { paddingLeft: gutter, paddingRight: gutter - space.md }]}>
                <SortMenu value={librarySort} options={VIDEO_SORTS} onChange={setLibrarySort} />
                <LayoutMenu value={videoLayout} onChange={setVideoLayout} />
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
    </View>
  );
}

export default function ActorRoute() {
  const { name } = useLocalSearchParams<{ name: string }>();
  return (
    <PreviewProvider>
      <ActorPage key={name} name={name} />
    </PreviewProvider>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  across: { width: '100%', aspectRatio: 1.1, borderRadius: 0 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  over: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  beside: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xxl, paddingBottom: space.lg },
  upright: { width: 240, aspectRatio: 3 / 4 },
  words: { flexShrink: 1, gap: space.xs },
  big: { fontSize: 52, lineHeight: 58, letterSpacing: -1.6 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.md, marginBottom: -space.md },
});
