import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import type { ListOptions } from '@/api/media';
import { haptic } from '@/haptics';
import { usePagedList } from '@/hooks/usePagedList';
import { usePreview } from '@/preview/PreviewProvider';
import { useSettings } from '@/settings/settings';
import { palette, radius, scrim, space, useColors } from '@/theme/theme';

import { Button } from './Button';
import { ErrorView, messageFor } from './ErrorView';
import { Icon } from './Icon';
import { Loading } from './Loading';
import { Poster } from './Poster';
import { Sheet } from './Sheet';
import { Text } from './Text';

type Props = {
  title: string;
  /** What choosing one does. */
  explain: string;
  /** The videos to choose from. */
  of: Pick<ListOptions, 'actor' | 'tag' | 'kind'>;
  current?: string;
  onChoose: (id: string) => Promise<unknown>;
  /** Ways back to how it was. */
  undo: { title: string; run: () => Promise<unknown> }[];
  onChange: () => void;
  onClose: () => void;
};

/** Which video stands for an actor or a tag. Pressing one takes it; holding it plays it first. */
export function CoverSheet({ title, explain, of, current, onChoose, undo, onChange, onClose }: Props) {
  const c = useColors();
  const list = usePagedList({ kind: 'video,anime', ...of, sort: 'recent' });
  const { previewsEnabled } = useSettings();
  const preview = usePreview();
  const stop = preview?.stop;
  useEffect(() => () => stop?.(), [stop]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const choose = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await work();
      haptic.success();
      onChange();
      onClose();
    } catch (e) {
      setError(messageFor(e instanceof Error ? e : new Error(String(e))).title);
      setBusy(false);
    }
  };
  const videos = list.items?.filter((m) => m.video?.hasThumbnail);
  let body;
  if (!videos)
    body = list.state.status === 'error' ? <ErrorView error={list.state.error} onRetry={list.refetch} /> : <Loading />;
  else
    body = (
      <FlatList
        style={styles.list}
        data={videos}
        extraData={preview?.activeKey}
        keyExtractor={(m) => m.id}
        numColumns={2}
        contentContainerStyle={styles.lines}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.6}
        ListEmptyComponent={
          <Text muted style={styles.none}>
            {list.items?.length
              ? 'No video here has a picture yet. They are made after a scan.'
              : 'There are no videos here to choose from.'}
          </Text>
        }
        renderItem={({ item: m }) => {
          const on = m.id === current;
          const key = `cover:${m.id}`;
          const holds = previewsEnabled && !!preview && !!m.video?.hasPreview;
          const take = () => void choose(() => onChoose(m.id));
          return (
            <View style={styles.item}>
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={m.title}
                accessibilityHint={holds ? 'Press and hold to watch it first' : undefined}
                aria-checked={on}
                onPress={take}
                onLongPress={holds ? () => preview.start(m, key) : undefined}
                delayLongPress={350}
                style={({ pressed }) => [styles.press, { opacity: pressed || busy ? 0.6 : 1 }]}>
                <Poster media={m} large previewKey={key} />
                <Text variant="meta" muted numberOfLines={1}>
                  {m.title}
                </Text>
              </Pressable>
              {/* Beside the pressable, not in it: a button can't hold another. */}
              <View style={styles.over} pointerEvents="box-none">
                {on && (
                  <View style={styles.on}>
                    <Icon name="check" size="sm" color={palette.dark.text} />
                  </View>
                )}
                {!on && preview?.activeKey === key && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Set ${m.title} as cover`}
                    disabled={busy}
                    onPress={take}
                    hitSlop={space.sm}
                    style={({ pressed }) => [styles.set, { opacity: pressed ? 0.75 : 1 }]}>
                    <Text variant="caption" color={palette.dark.primaryText}>
                      Set as cover
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          );
        }}
      />
    );
  return (
    <Sheet title={title} onClose={onClose} tall>
      <Text muted>
        {explain}
        {previewsEnabled ? ' Hold one to watch it first.' : ''}
      </Text>
      {!!error && (
        <Text variant="meta" color={c.danger} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {undo.map((u) => (
        <Button key={u.title} title={u.title} variant="secondary" onPress={() => void choose(u.run)} disabled={busy} />
      ))}
      {body}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, marginHorizontal: -space.md / 2 },
  lines: { gap: space.md, paddingBottom: space.lg },
  // Half each, so that a last one on its own is no wider than the rest.
  item: { width: '50%', paddingHorizontal: space.md / 2 },
  none: { paddingHorizontal: space.md / 2 },
  press: { gap: space.xs },
  over: { position: 'absolute', top: 0, left: space.md / 2, right: space.md / 2, aspectRatio: 16 / 9 },
  on: {
    position: 'absolute',
    top: 6,
    right: 6,
    padding: space.xs,
    borderRadius: radius.sm,
    backgroundColor: scrim.badge,
  },
  set: {
    position: 'absolute',
    bottom: space.sm,
    alignSelf: 'center',
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: palette.dark.primary,
  },
});
