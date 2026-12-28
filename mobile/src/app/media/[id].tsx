import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { addActor, getMedia, removeActor, type Media } from '@/api/media';
import { ActorChip } from '@/components/ActorChip';
import { Button } from '@/components/Button';
import { ErrorView } from '@/components/ErrorView';
import { Skeleton } from '@/components/Skeleton';
import { Poster } from '@/components/Poster';
import { Text } from '@/components/Text';
import { formatBytes, formatDuration } from '@/format';
import { haptic } from '@/haptics';
import { getLocal, newest } from '@/progress/store';
import { formatTime } from '@/hooks/usePlayerStatus';
import { useAsync } from '@/hooks/useAsync';
import { hitTarget, radius, space, typography, useColors } from '@/theme/theme';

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

type Resume = { positionMs?: number; page?: number };

/** Where to pick up: the newer of the server's row and what this device saved locally. */
function useResume(m: Media): Resume | undefined {
  const [local, setLocal] = useState<(Resume & { clientTs: string }) | undefined>();
  useEffect(() => {
    let alive = true;
    void getLocal(m.id).then((e) => alive && setLocal(e));
    return () => {
      alive = false;
    };
  }, [m.id]);
  const server = m.progress && !m.progress.completed ? m.progress : undefined;
  return newest<Resume & { clientTs?: string; updatedAt?: string }>(local, server);
}

function Details({ m: initial }: { m: Media }) {
  const c = useColors();
  const [m, setM] = useState(initial);
  const resume = useResume(m);
  const resumeSec = resume?.positionMs ? Math.floor(resume.positionMs / 1000) : 0;
  const resumePage = resume?.page && resume.page > 1 ? resume.page : 0;
  const insets = useSafeAreaInsets();
  const isVideo = m.kind === 'video';
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 56 }]}>
      <Poster media={m} large style={styles.poster} />
      <Text variant="title" accessibilityRole="header">
        {m.title}
      </Text>
      <Text muted>
        {[
          isVideo ? 'Video' : `Comic · ${m.comic?.pageCount ?? 0} pages`,
          m.video && formatDuration(m.video.durationMs),
          m.video && m.video.height > 0 && `${m.video.width}×${m.video.height}`,
          formatBytes(m.sizeBytes),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {isVideo && <ActorEditor m={m} onChange={setM} />}
      <Button
        title={
          isVideo
            ? resumeSec > 5
              ? `Resume from ${formatTime(resumeSec)}`
              : 'Play'
            : resumePage
              ? `Continue on page ${resumePage}`
              : 'Read'
        }
        onPress={() => {
          haptic.impact();
          return isVideo
            ? router.push({
                pathname: '/player/[id]',
                params: { id: m.id, title: m.title, at: resumeSec > 5 ? String(resumeSec) : undefined },
              })
            : router.push({
                pathname: '/reader/[id]',
                params: { id: m.id, title: m.title, page: resumePage ? String(resumePage) : undefined },
              });
        }}
        style={styles.cta}
      />
    </ScrollView>
  );
}

function DetailsSkeleton() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.content, { paddingTop: insets.top + 56, backgroundColor: c.bg, flex: 1 }]}
      accessibilityLabel="Loading"
      accessibilityRole="progressbar">
      <Skeleton width="100%" aspectRatio={16 / 9} />
      <Skeleton width="60%" height={24} />
      <Skeleton width="40%" height={14} />
      <Skeleton width="100%" height={44} />
    </View>
  );
}

export default function MediaDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, refetch } = useAsync((signal) => getMedia(id, { signal }), [id]);
  if (state.status === 'error' && !state.data) return <ErrorView error={state.error} onRetry={refetch} />;
  if (!state.data) return <DetailsSkeleton />;
  return <Details m={state.data} />;
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md },
  poster: { borderRadius: radius.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  editor: { gap: space.sm },
  addRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  input: { flex: 1, minHeight: hitTarget, borderRadius: radius.md, paddingHorizontal: space.md },
  cta: { marginTop: space.md },
});
