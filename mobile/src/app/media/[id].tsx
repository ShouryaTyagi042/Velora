import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addActor, getMedia, listMedia, moveToBin, removeActor, restoreFromBin, type Media } from '@/api/media';
import { noteBinned, noteRestored, useBinned } from '@/binned';
import { ActorTile } from '@/components/ActorTile';
import { BackButton } from '@/components/BackButton';
import { Button } from '@/components/Button';
import { ErrorView } from '@/components/ErrorView';
import { Icon } from '@/components/Icon';
import { MediaCarousel } from '@/components/MediaCarousel';
import { MetaRow } from '@/components/MetaRow';
import { Poster } from '@/components/Poster';
import { SectionHeader } from '@/components/SectionHeader';
import { Skeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { formatBytes, formatDuration, plural } from '@/format';
import { haptic } from '@/haptics';
import { useActors } from '@/hooks/useActors';
import { useAsync } from '@/hooks/useAsync';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { formatTime } from '@/hooks/usePlayerStatus';
import { openActor, playVideo, readComic } from '@/nav';
import { LiveScreen, useLive } from '@/live/Live';
import { markFinished, resumePoint, type Resume } from '@/progress/resume';
import {
  hitTarget,
  maxWidth,
  radius,
  space,
  typography,
  useColors,
  useGutter,
  useWide,
  type Colors,
} from '@/theme/theme';

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Who is in it, each leading to their page. Changing that is rare, so it waits behind Edit. Actors
 * from the folder name have no remove button: rename the folder instead.
 */
function Actors({ m, onChange }: { m: Media; onChange: () => void }) {
  const c = useColors();
  const { actors, refetch } = useActors();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await work();
      setName('');
      onChange();
      refetch();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = () => {
    if (name.trim()) void run(() => addActor(m.id, name.trim()));
  };

  return (
    <View style={styles.group}>
      <SectionHeader title="Actors" flush>
        <Button
          title={editing ? 'Done' : m.actors ? 'Edit' : 'Add'}
          variant="quiet"
          onPress={() => {
            setEditing(!editing);
            setError(undefined);
          }}
          style={styles.edit}
        />
      </SectionHeader>
      {m.actors ? (
        <View style={styles.people}>
          {m.actors.map((a) => (
            <ActorTile
              key={a.name}
              tag={a}
              actor={actors?.find((x) => x.name === a.name)}
              editing={editing}
              busy={busy}
              onRemove={() => void run(() => removeActor(m.id, a.name))}
            />
          ))}
        </View>
      ) : (
        !editing && <Text muted>Nobody yet. Add an actor and this video joins their page.</Text>
      )}
      {editing && (
        <View style={styles.addRow}>
          <TextInput
            autoFocus
            value={name}
            onChangeText={setName}
            placeholder="Add an actor by name"
            placeholderTextColor={c.textMuted}
            returnKeyType="done"
            onSubmitEditing={submit}
            autoCapitalize="words"
            accessibilityLabel="Actor’s name"
            style={[typography.body, styles.input, { color: c.text, backgroundColor: c.surfaceAlt }]}
          />
          <Button title="Add" variant="secondary" onPress={submit} busy={busy} disabled={!name.trim()} />
        </View>
      )}
      {!!error && (
        <Text variant="caption" color={c.danger} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

type Data = { m: Media; resume: Resume };

/** Play first, then the alternatives that make sense for where the user is. */
function Actions({ m, resume, onChange }: Data & { onChange: () => void }) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const isVideo = m.kind === 'video';
  const started = !!(resume.positionMs || resume.page);

  const open = (fromStart: boolean) => {
    haptic.impact();
    if (isVideo) playVideo(m.id, fromStart ? 0 : (resume.positionMs ?? 0) / 1000);
    else readComic(m.id, m.title, fromStart ? 1 : resume.page);
  };
  const finish = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await markFinished(m);
      haptic.success();
      onChange();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (m.unreadable)
    return (
      <Text color={c.danger} accessibilityRole="alert">
        This file is damaged or in a format the server can’t read. Replace it, then rescan.
      </Text>
    );

  let primary = isVideo ? 'Play' : 'Read';
  if (resume.positionMs) primary = `Resume from ${formatTime(resume.positionMs / 1000)}`;
  else if (resume.page) primary = `Continue on page ${resume.page}`;
  else if (resume.finished) primary = isVideo ? 'Watch again' : 'Read again';
  return (
    <View style={styles.group}>
      <Button title={primary} icon={isVideo ? 'play' : 'comic'} onPress={() => open(false)} style={styles.primary} />
      {started && (
        <View style={styles.pair}>
          <Button title="Start over" icon="replay" variant="secondary" onPress={() => open(true)} style={styles.flex} />
          <Button
            title={isVideo ? 'Mark watched' : 'Mark read'}
            icon="check"
            variant="secondary"
            onPress={() => void finish()}
            busy={busy}
            style={styles.flex}
          />
        </View>
      )}
      {!!error && (
        <Text variant="caption" color={c.danger} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

/** No question first: it can be undone, and nothing on the server is deleted yet. */
function MoveToBin({ m }: { m: Media }) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const move = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await moveToBin(m.id);
      haptic.success();
      noteBinned(m.id);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <View style={styles.group}>
      <Button
        title="Move to bin"
        icon="bin"
        variant="danger"
        onPress={() => void move()}
        busy={busy}
        style={styles.toBin}
      />
      {!!error && (
        <Text variant="caption" color={c.danger} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

/** What the page becomes once its video is in the bin. */
function Binned({ m, onRestored }: { m: Media; onRestored: () => void }) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const undo = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await restoreFromBin(m.id);
      noteRestored(m.id);
      onRestored();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <View style={[styles.binned, { backgroundColor: c.bg }]} accessibilityLiveRegion="polite">
      <BackButton />
      <Icon name="bin" size="xl" color={c.textMuted} />
      <Text variant="headline" style={styles.middle}>
        “{m.title}” is in the bin
      </Text>
      <Text muted style={styles.middle}>
        Its file stays on the server until you delete it there.
      </Text>
      <View style={styles.binnedActions}>
        <Button title="Undo" variant="secondary" onPress={() => void undo()} busy={busy} style={styles.flex} />
        <Button
          title="Open bin"
          variant="secondary"
          onPress={() => router.replace('/bin')}
          disabled={busy}
          style={styles.flex}
        />
      </View>
      {!!error && (
        <Text variant="caption" color={c.danger} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

/** What to watch after it: everything else with the first person in it. */
function More({ m }: { m: Media }) {
  const actor = m.actors?.[0]?.name;
  const { state } = useAsync(
    async (signal) => (actor ? (await listMedia({ kind: 'video', actor, limit: 20 }, { signal })).items : []),
    [actor],
  );
  const binned = useBinned();
  const others = state.data?.filter((x) => x.id !== m.id && !binned.ids.has(x.id)) ?? [];
  if (!actor || others.length === 0) return null;
  return (
    <MediaCarousel
      title={`More with ${actor}`}
      items={others}
      on={actor}
      action={{ title: 'See all', onPress: () => openActor(actor) }}
    />
  );
}

/** For whoever looks after the server. Last, and quiet. */
function FileFacts({ m }: { m: Media }) {
  const rows = [
    ['Added', new Date(m.addedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })],
    ['Size', formatBytes(m.sizeBytes)],
    ['Picture', m.video && m.video.height > 0 ? `${m.video.width} × ${m.video.height}` : ''],
    ['Codec', m.video?.codec?.toUpperCase() ?? ''],
  ].filter(([, v]) => v);
  return (
    <View style={styles.group}>
      <SectionHeader title="File" flush />
      <View style={styles.facts}>
        {rows.map(([k, v]) => (
          <View key={k} style={styles.fact}>
            <Text variant="meta" faint>
              {k}
            </Text>
            <Text variant="meta" muted>
              {v}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Picture, title, play: everything else is below. Side by side on a desktop. */
function Details({ m, resume, onChange }: Data & { onChange: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const gutter = useGutter();
  const isVideo = m.kind === 'video';
  const lists = useLive();
  const padded = { paddingHorizontal: gutter };
  const picture = (
    <Pressable
      disabled={m.unreadable}
      onPress={() => (isVideo ? playVideo(m.id) : readComic(m.id, m.title, resume.page))}
      accessible={false} // the button below says the same thing
      focusable={false}>
      <Poster media={m} large style={!wide && isVideo ? styles.bleed : undefined} />
    </Pressable>
  );
  const heading = (
    <View style={[styles.main, wide && styles.beside]}>
      <View style={[styles.heading, !wide && !isVideo && styles.centred]}>
        <Text
          variant={wide ? 'display' : 'title'}
          accessibilityRole="header"
          style={!wide && !isVideo && styles.middle}>
          {m.title}
        </Text>
        <MetaRow
          facts={[
            isVideo ? m.video && formatDuration(m.video.durationMs, true) : plural(m.comic?.pageCount ?? 0, 'page'),
            resume.finished && (isVideo ? 'Watched' : 'Read'),
            isVideo && m.video && m.video.height >= 720 && quality(m.video.height),
          ]}
        />
      </View>
      <Actions m={m} resume={resume} onChange={onChange} />
      {isVideo && <Actors m={m} onChange={onChange} />}
    </View>
  );
  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.page,
          { paddingTop: insets.top + (wide || !isVideo ? TOP : 0), paddingBottom: insets.bottom + space.xxl },
        ]}
        onScroll={lists?.pageMoved}
        scrollEventThrottle={64}
        keyboardShouldPersistTaps="handled">
        {wide ? (
          <View style={[styles.columns, padded]}>
            <View style={isVideo ? styles.still : styles.coverWide}>{picture}</View>
            {heading}
          </View>
        ) : (
          <>
            <View style={!isVideo && styles.cover}>{picture}</View>
            <View style={padded}>{heading}</View>
          </>
        )}
        {isVideo && <More m={m} />}
        <View style={[styles.foot, padded]}>
          <FileFacts m={m} />
          {isVideo && <MoveToBin m={m} />}
        </View>
      </ScrollView>
      <BackButton />
    </View>
  );
}

const quality = (height: number) => (height >= 2160 ? '4K' : `${height >= 1080 ? 1080 : 720}p`);

function DetailsSkeleton({ c }: { c: Colors }) {
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const gutter = useGutter();
  return (
    <View
      style={[styles.root, { paddingTop: insets.top + (wide ? TOP : 0), backgroundColor: c.bg }]}
      accessibilityLabel="Loading"
      accessibilityRole="progressbar">
      <View style={wide ? [styles.page, styles.columns, { paddingHorizontal: gutter }] : undefined}>
        <View style={wide && styles.still}>
          <Skeleton width="100%" aspectRatio={16 / 9} />
        </View>
        <View style={[styles.main, wide ? styles.beside : { padding: gutter }]}>
          <Skeleton width="60%" height={24} />
          <Skeleton width="40%" height={14} />
          <Skeleton width="100%" height={hitTarget} />
        </View>
      </View>
      <BackButton />
    </View>
  );
}

export default function MediaDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const { state, refetch } = useAsync(
    async (signal): Promise<Data> => {
      const m = await getMedia(id, { signal });
      return { m, resume: await resumePoint(m) };
    },
    [id],
  );
  // Coming back from the player, the resume point has moved.
  useRefetchOnReturn(refetch);
  const binned = useBinned().ids.has(id);
  const data = state.data?.m.id === id ? state.data : undefined;
  if (binned && data) return <Binned m={data.m} onRestored={refetch} />;
  if (state.status === 'error' && !data)
    return (
      <View style={[styles.root, { backgroundColor: c.bg }]}>
        <ErrorView error={state.error} onRetry={refetch} />
        <BackButton />
      </View>
    );
  if (!data) return <DetailsSkeleton c={c} />;
  return (
    <LiveScreen>
      <Details key={id} {...data} onChange={refetch} />
    </LiveScreen>
  );
}

const TOP = hitTarget + space.xl; // clears the back button

const styles = StyleSheet.create({
  root: { flex: 1 },
  page: { gap: space.xl, width: '100%', maxWidth: maxWidth.page, alignSelf: 'center' },
  columns: { flexDirection: 'row', gap: space.xxl, alignItems: 'flex-start' },
  still: { flex: 3 },
  coverWide: { width: 300 },
  main: { gap: space.xl },
  beside: { flex: 2 },
  heading: { gap: space.xs },
  centred: { alignItems: 'center' },
  cover: { width: '56%', maxWidth: 260, alignSelf: 'center' },
  bleed: { borderRadius: 0 },
  group: { gap: space.sm },
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: space.sm },
  primary: { minHeight: 52 },
  people: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: space.md },
  edit: { paddingHorizontal: 0 },
  addRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center', marginTop: space.xs },
  input: { flex: 1, minHeight: hitTarget, borderRadius: radius.md, paddingHorizontal: space.md },
  foot: { gap: space.lg },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xxl, rowGap: space.md },
  fact: { gap: 2 },
  toBin: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  binned: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.md },
  binnedActions: { flexDirection: 'row', gap: space.sm, width: '100%', maxWidth: maxWidth.form },
  middle: { textAlign: 'center' },
});
