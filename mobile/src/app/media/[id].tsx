import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getMedia, listMedia, moveToBin, restoreFromBin, setCoverVideo, type Media } from '@/api/media';
import { noteBinned, noteRestored, useBinned } from '@/binned';
import { ActorChoices } from '@/components/ActorChoices';
import { ActorSheet } from '@/components/ActorSheet';
import { ActorTile } from '@/components/ActorTile';
import { BackButton } from '@/components/BackButton';
import { Button } from '@/components/Button';
import { ErrorView } from '@/components/ErrorView';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { MarkButton } from '@/components/MarkButton';
import { MediaCarousel } from '@/components/MediaCarousel';
import { hasClips } from '@/components/MediaLoop';
import { MetaRow } from '@/components/MetaRow';
import { Poster } from '@/components/Poster';
import { ProgressBar } from '@/components/ProgressBar';
import { SectionHeader } from '@/components/SectionHeader';
import { Sheet } from '@/components/Sheet';
import { Skeleton } from '@/components/Skeleton';
import { StackButton } from '@/components/StackButton';
import { TagLinks } from '@/components/TagLinks';
import { TagSheet } from '@/components/TagSheet';
import { Tap } from '@/components/Tap';
import { Text } from '@/components/Text';
import { formatBytes, formatDuration, plural } from '@/format';
import { haptic } from '@/haptics';
import { useActors } from '@/hooks/useActors';
import { useAsync } from '@/hooks/useAsync';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { formatTime } from '@/hooks/usePlayerStatus';
import { filingOf, WORDS } from '@/library/kinds';
import { openActor, playVideo, readComic } from '@/nav';
import { LEAD, LiveScreen, useLive, useLiveList, type Box } from '@/live/Live';
import { markFinished, resumePoint, type Resume } from '@/progress/resume';
import {
  fadeInto,
  hitTarget,
  maxWidth,
  palette,
  radius,
  scrim,
  space,
  useColors,
  useGutter,
  useWide,
  type Colors,
} from '@/theme/theme';

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Who is in it, or its series, each leading to their page. */
function Actors({ m, onChange }: { m: Media; onChange: () => void }) {
  const filing = filingOf(m);
  const series = filing === 'series';
  const people = useActors(filing);
  const c = useColors();
  const gutter = useGutter();
  const wide = useWide();
  const [open, setOpen] = useState<'edit' | 'cover'>();
  // On a phone the row runs to the screen's edges, so a name cut off at the right says there's more.
  const edge = wide ? 0 : gutter;
  return (
    <View style={styles.group}>
      <SectionHeader title={series ? 'Series' : 'Actors'} flush>
        {m.actors && m.video?.hasThumbnail && (
          <Button
            title="Set as cover"
            label={series ? 'Set as the series’ cover video' : 'Set as an actor’s cover video'}
            variant="quiet"
            onPress={() => setOpen('cover')}
            style={styles.edit}
          />
        )}
        <Button
          title={m.actors ? 'Edit' : 'Add'}
          label={series ? (m.actors ? 'Edit series' : 'Add a series') : m.actors ? 'Edit actors' : 'Add an actor'}
          variant="quiet"
          onPress={() => setOpen('edit')}
          style={styles.edit}
        />
      </SectionHeader>
      {m.actors ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -edge }}
          contentContainerStyle={[styles.people, { paddingHorizontal: edge }]}>
          {m.actors.map((a) => (
            <ActorTile key={a.name} filing={filing} tag={a} actor={people.actors?.find((x) => x.name === a.name)} />
          ))}
        </ScrollView>
      ) : (
        <Text muted>
          {series
            ? 'No series yet. Add one and this episode joins its page.'
            : 'Nobody yet. Add an actor and this video joins their page.'}
        </Text>
      )}
      {open === 'cover' && m.actors && (
        <Sheet title="Set as cover video for" onClose={() => setOpen(undefined)}>
          <Text muted>
            {series
              ? 'It plays at the top of its page. Its picture'
              : 'It plays at the top of their page. Their picture'}{' '}
            stays as it is.
          </Text>
          <ActorChoices
            actors={m.actors}
            people={people.actors}
            c={c}
            doneText="This is the cover video"
            isDone={(name) => {
              const a = people.actors?.find((x) => x.name === name);
              return !!a?.portraitChosen && a.portrait?.mediaId === m.id;
            }}
            onChoose={async (name) => {
              await setCoverVideo(name, m.id);
              people.refetch();
            }}
          />
          <Button title="Done" variant="secondary" onPress={() => setOpen(undefined)} />
        </Sheet>
      )}
      {open === 'edit' && (
        <ActorSheet
          id={m.id}
          filing={filing}
          tags={m.actors ?? []}
          people={people}
          onChange={onChange}
          onClose={() => setOpen(undefined)}
        />
      )}
    </View>
  );
}

/** What can be done with it, side by side: the two lists, tags, what the file is, the bin. */
function Tools({ m, onChange }: { m: Media; onChange: () => void }) {
  const c = useColors();
  const [open, setOpen] = useState<'tags' | 'file'>();
  const [error, setError] = useState<string>();
  const busy = useRef(false);
  // No question first: it can be undone, and nothing on the server is deleted yet.
  const bin = async () => {
    if (busy.current) return;
    busy.current = true;
    setError(undefined);
    try {
      await moveToBin(m.id);
      haptic.success();
      noteBinned(m.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      busy.current = false;
    }
  };
  return (
    <View style={styles.group}>
      <View style={styles.tools}>
        <MarkButton item={m} mark="favorite" />
        <MarkButton item={m} mark="watchLater" />
        <StackButton icon="tag" text="Tags" label="Edit tags" onPress={() => setOpen('tags')} />
        <StackButton icon="info" text="File" label="File details" onPress={() => setOpen('file')} />
        {m.kind === 'video' && (
          <StackButton icon="bin" text="Bin" label="Move to bin" onPress={() => void bin()} color={c.danger} />
        )}
      </View>
      {!!error && (
        <Text variant="caption" color={c.danger} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {!!m.tags && <TagLinks names={m.tags} />}
      {open === 'tags' && <TagSheet id={m.id} onChange={onChange} onClose={() => setOpen(undefined)} />}
      {open === 'file' && <FileSheet m={m} onClose={() => setOpen(undefined)} />}
    </View>
  );
}

type Data = { m: Media; resume: Resume };

/** What pressing play or read does from here. */
function playText(m: Media, resume: Resume): string {
  const isVideo = m.kind === 'video';
  if (resume.positionMs) return `Resume from ${formatTime(resume.positionMs / 1000)}`;
  if (resume.page) return `Continue on page ${resume.page}`;
  if (resume.finished) return isVideo ? 'Watch again' : 'Read again';
  return isVideo ? 'Play' : 'Read';
}

/** Reading, then the alternatives that make sense for where the user is. */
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

  // A video is played from its picture.
  if (isVideo && !started) return null;
  return (
    <View style={styles.group}>
      {!isVideo && (
        <Button title={playText(m, resume)} icon="comic" onPress={() => open(false)} style={styles.primary} />
      )}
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

/** What to watch after it: everything else with the first person in it, or of its series. */
function More({ m }: { m: Media }) {
  const filing = filingOf(m);
  const actor = m.actors?.[0]?.name;
  const { state } = useAsync(
    async (signal) =>
      actor ? (await listMedia({ kind: WORDS[filing].kind, actor, limit: 20 }, { signal })).items : [],
    [actor, filing],
  );
  const binned = useBinned();
  const others = state.data?.filter((x) => x.id !== m.id && !binned.ids.has(x.id)) ?? [];
  if (!actor || others.length === 0) return null;
  return (
    <MediaCarousel
      title={`More ${filing === 'series' ? 'of' : 'with'} ${actor}`}
      items={others}
      on={actor}
      action={{ title: 'See all', onPress: () => openActor(actor, filing) }}
    />
  );
}

/** Anything else in the library, picked at random; what the row above can't show comes first. */
function MoreToWatch({ m }: { m: Media }) {
  const c = useColors();
  const actor = m.actors?.[0]?.name;
  const { state, refetch } = useAsync(
    async (signal) => (await listMedia({ kind: WORDS[filingOf(m)].kind, sort: 'random', limit: 30 }, { signal })).items,
    [m.id],
  );
  const binned = useBinned();
  const others = state.data?.filter((x) => x.id !== m.id && !x.unreadable && !binned.ids.has(x.id)) ?? [];
  if (others.length === 0) return null;
  const above = (x: Media) => !!x.actors?.some((a) => a.name === actor);
  const items = [...others.filter((x) => !above(x)), ...others.filter(above)].slice(0, 12);
  return (
    <MediaCarousel
      key={items[0].id} // others start from the first
      title="More to watch"
      items={items}
      trailing={
        others.length > 1 && (
          <IconButton icon="shuffle" label="Show other videos" onPress={refetch} color={c.textMuted} />
        )
      }
    />
  );
}

/** For whoever looks after the server. */
function FileSheet({ m, onClose }: { m: Media; onClose: () => void }) {
  const rows = [
    ['Title', m.title],
    ['Added', new Date(m.addedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })],
    ['Size', formatBytes(m.sizeBytes)],
    ['Length', m.video && m.video.durationMs > 0 ? formatTime(m.video.durationMs / 1000) : ''],
    ['Picture', m.video && m.video.height > 0 ? `${m.video.width} × ${m.video.height}` : ''],
    ['Codec', m.video?.codec?.toUpperCase() ?? ''],
    ['Type', m.mimeType ?? ''],
  ].filter(([, v]) => v);
  return (
    <Sheet title="File details" onClose={onClose}>
      {rows.map(([k, v]) => (
        <View key={k} style={styles.fact}>
          <Text muted>{k}</Text>
          <Text style={styles.value}>{v}</Text>
        </View>
      ))}
      <Button title="Close" variant="secondary" onPress={onClose} />
    </Sheet>
  );
}

/** The film: its clips over its picture, its title and the way to play it on that. */
function Film({ m, resume }: Data) {
  const page = useColors();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const box = useRef<Box>(null);
  const { live } = useLiveList(hasClips(m) ? LEAD : null, box);
  // On a phone the picture runs to the edges and fades into the page, as an actor's does on theirs.
  const c = wide ? palette.dark : page;
  const play = () => {
    haptic.impact();
    playVideo(m.id, (resume.positionMs ?? 0) / 1000);
  };
  return (
    <View ref={box} collapsable={false}>
      <Pressable
        disabled={m.unreadable}
        onPress={play}
        accessible={false} // the button on it says the same thing
        focusable={false}>
        <Poster
          media={m}
          large
          live={live}
          style={wide ? undefined : { ...styles.bleed, minHeight: 220 + insets.top }}
        />
      </Pressable>
      <View style={[styles.shade, { backgroundImage: wide ? scrim.up : fadeInto(page.bg, 15) }]} pointerEvents="none" />
      <View style={[styles.words, wide && styles.wordsWide]} pointerEvents="box-none">
        <View style={styles.title} pointerEvents="none">
          <Text variant="display" color={c.text} accessibilityRole="header" numberOfLines={2}>
            {m.title}
          </Text>
          <MetaRow
            color={wide ? c.text : undefined}
            facts={[
              m.video && formatDuration(m.video.durationMs, true),
              !!resume.positionMs && `Resumes at ${formatTime(resume.positionMs / 1000)}`,
              resume.finished && 'Watched',
              m.video && m.video.height >= 720 && quality(m.video.height),
            ]}
          />
        </View>
        {!m.unreadable && (
          <Tap
            accessibilityRole="button"
            accessibilityLabel={playText(m, resume)}
            onPress={play}
            pressedScale={0.86}
            pressedOpacity={0.85}
            style={[styles.play, { backgroundColor: c.primary }]}>
            <Icon name="play" size="lg" color={c.primaryText} />
          </Tap>
        )}
      </View>
      {!wide && <ProgressBar media={m} />}
    </View>
  );
}

/** The picture first, with what to do with it below. Side by side on a desktop. */
function Details({ m, resume, onChange }: Data & { onChange: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const gutter = useGutter();
  const isVideo = m.kind === 'video';
  const lists = useLive();
  const padded = { paddingHorizontal: gutter };
  const picture = isVideo ? (
    <Film m={m} resume={resume} />
  ) : (
    <Pressable
      disabled={m.unreadable}
      onPress={() => readComic(m.id, m.title, resume.page)}
      accessible={false} // the button below says the same thing
      focusable={false}>
      <Poster media={m} large />
    </Pressable>
  );
  const rest = (
    <View style={[styles.main, wide && styles.beside]}>
      {!isVideo && (
        <View style={[styles.heading, !wide && styles.centred]}>
          <Text variant={wide ? 'display' : 'title'} accessibilityRole="header" style={!wide && styles.middle}>
            {m.title}
          </Text>
          <MetaRow facts={[plural(m.comic?.pageCount ?? 0, 'page'), resume.finished && 'Read']} />
        </View>
      )}
      <Actions m={m} resume={resume} onChange={onChange} />
      <Tools m={m} onChange={onChange} />
      {isVideo && <Actors m={m} onChange={onChange} />}
    </View>
  );
  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.page,
          { paddingTop: wide || !isVideo ? insets.top + TOP : 0, paddingBottom: insets.bottom + space.xxl },
        ]}
        onScroll={lists?.pageMoved}
        scrollEventThrottle={64}
        keyboardShouldPersistTaps="handled">
        {wide ? (
          <View style={[styles.columns, padded]}>
            <View style={isVideo ? styles.still : styles.coverWide}>{picture}</View>
            {rest}
          </View>
        ) : (
          <>
            <View style={!isVideo && styles.cover}>{picture}</View>
            <View style={padded}>{rest}</View>
          </>
        )}
        {isVideo && <More m={m} />}
        {isVideo && <MoreToWatch m={m} />}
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
      style={[styles.root, { paddingTop: wide ? insets.top + TOP : 0, backgroundColor: c.bg }]}
      accessibilityLabel="Loading"
      accessibilityRole="progressbar">
      <View style={wide ? [styles.page, styles.columns, { paddingHorizontal: gutter }] : undefined}>
        <View style={wide && styles.still}>
          <Skeleton width="100%" aspectRatio={wide ? 16 / 9 : ACROSS} />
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

/** The picture on a phone, the same shape as an actor's. */
const ACROSS = 1.1;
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
  bleed: { borderRadius: 0, aspectRatio: ACROSS },
  // A pixel past the edge: rounding must not leave a line of film under it.
  shade: { position: 'absolute', left: 0, right: 0, bottom: -1, height: '65%' },
  words: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
  wordsWide: { padding: space.xl },
  title: { flex: 1, gap: space.xs },
  play: { width: 56, height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  group: { gap: space.sm },
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: space.sm },
  primary: { minHeight: 52 },
  people: { gap: space.md },
  edit: { paddingHorizontal: space.xs },
  tools: { flexDirection: 'row', justifyContent: 'space-between', maxWidth: maxWidth.form },
  value: { flexShrink: 1, textAlign: 'right' },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg },
  binned: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.md },
  binnedActions: { flexDirection: 'row', gap: space.sm, width: '100%', maxWidth: maxWidth.form },
  middle: { textAlign: 'center' },
});
