import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getMedia, type Media } from '@/api/media';
import { ActorChip } from '@/components/ActorChip';
import { Button } from '@/components/Button';
import { ErrorView } from '@/components/ErrorView';
import { Loading } from '@/components/Loading';
import { Text } from '@/components/Text';
import { useAsync } from '@/hooks/useAsync';
import { radius, space, useColors } from '@/theme/theme';

export function formatBytes(n: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}

function Details({ m }: { m: Media }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const isVideo = m.kind === 'video';
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.content, { paddingTop: insets.top + 56 }]}>
      <View style={[styles.poster, { aspectRatio: isVideo ? 16 / 9 : 2 / 3, backgroundColor: c.surfaceAlt }]}>
        <Text variant="largeTitle" muted>
          {isVideo ? '▶' : '▤'}
        </Text>
      </View>
      <Text variant="title" accessibilityRole="header">
        {m.title}
      </Text>
      <Text muted>
        {isVideo ? 'Video' : `Comic · ${m.comic?.pageCount ?? 0} pages`} · {formatBytes(m.sizeBytes)}
      </Text>
      {isVideo && (m.actors?.length ?? 0) > 0 && (
        <View style={styles.chips}>
          {m.actors!.map((a) => (
            <ActorChip key={a.name} tag={a} />
          ))}
        </View>
      )}
      <Button
        title={isVideo ? 'Play' : 'Read'}
        onPress={() =>
          isVideo ? router.push({ pathname: '/player/[id]', params: { id: m.id, title: m.title } }) : undefined
        }
        style={styles.cta}
      />
    </ScrollView>
  );
}

export default function MediaDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, refetch } = useAsync((signal) => getMedia(id, { signal }), [id]);
  if (state.status === 'error' && !state.data) return <ErrorView error={state.error} onRetry={refetch} />;
  if (!state.data) return <Loading />;
  return <Details m={state.data} />;
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md },
  poster: { width: '100%', borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cta: { marginTop: space.md },
});
