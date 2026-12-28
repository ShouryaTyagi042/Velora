import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { addActor, getMedia, removeActor, type Media } from '@/api/media';
import { ActorChip } from '@/components/ActorChip';
import { Button } from '@/components/Button';
import { ErrorView } from '@/components/ErrorView';
import { Loading } from '@/components/Loading';
import { Text } from '@/components/Text';
import { useAsync } from '@/hooks/useAsync';
import { hitTarget, radius, space, typography, useColors } from '@/theme/theme';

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

function errorText(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : String(e);
}

/** Manual actors: add by name, remove with ✕. Folder actors have no ✕ (rename the folder). */
function ActorEditor({ m, onChange }: { m: Media; onChange: (m: Media) => void }) {
  const c = useColors();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      onChange(await addActor(m.id, name));
      setName('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (actor: string) => {
    setError(undefined);
    try {
      await removeActor(m.id, actor);
      onChange({ ...m, actors: m.actors?.filter((a) => a.name !== actor) });
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <View style={styles.editor}>
      {(m.actors?.length ?? 0) > 0 && (
        <View style={styles.chips}>
          {m.actors!.map((a) => (
            <ActorChip key={a.name} tag={a} onRemove={a.source === 'manual' ? () => remove(a.name) : undefined} />
          ))}
        </View>
      )}
      <View style={styles.addRow}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Add actor"
          placeholderTextColor={c.textMuted}
          returnKeyType="done"
          onSubmitEditing={submit}
          autoCapitalize="words"
          accessibilityLabel="Actor name"
          style={[styles.input, typography.body, { color: c.text, backgroundColor: c.surfaceAlt }]}
        />
        <Button title="Add" variant="secondary" onPress={submit} busy={busy} disabled={!name.trim()} />
      </View>
      {error && (
        <Text variant="caption" color={c.danger} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

function Details({ m: initial }: { m: Media }) {
  const c = useColors();
  const [m, setM] = useState(initial);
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
      {isVideo && <ActorEditor m={m} onChange={setM} />}
      <Button
        title={isVideo ? 'Play' : 'Read'}
        onPress={() =>
          router.push({ pathname: isVideo ? '/player/[id]' : '/reader/[id]', params: { id: m.id, title: m.title } })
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
  editor: { gap: space.sm },
  addRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  input: { flex: 1, minHeight: hitTarget, borderRadius: radius.md, paddingHorizontal: space.md },
  cta: { marginTop: space.md },
});
