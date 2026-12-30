import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { clearFace, clearPortrait, setPortrait, type Actor } from '@/api/media';
import { haptic } from '@/haptics';
import { usePagedList } from '@/hooks/usePagedList';
import { palette, radius, scrim, space, useColors } from '@/theme/theme';

import { Button } from './Button';
import { ErrorView, messageFor } from './ErrorView';
import { Icon } from './Icon';
import { Loading } from './Loading';
import { Poster } from './Poster';
import { Sheet } from './Sheet';
import { Text } from './Text';

type Props = { actor: Actor; onChange: () => void; onClose: () => void };

/** Which of an actor's videos gives them their picture, everywhere they appear. */
export function PortraitSheet({ actor, onChange, onClose }: Props) {
  const c = useColors();
  const list = usePagedList({ kind: 'video', actor: actor.name, sort: 'recent' });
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
        style={styles.flex}
        data={videos}
        keyExtractor={(m) => m.id}
        numColumns={2}
        columnWrapperStyle={styles.line}
        contentContainerStyle={styles.lines}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.6}
        ListEmptyComponent={<Text muted>None of their videos has a picture yet. They are made after a scan.</Text>}
        renderItem={({ item: m }) => {
          const on = m.id === actor.portrait?.mediaId;
          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel={`Picture from ${m.title}`}
              aria-checked={on}
              onPress={() => void choose(() => setPortrait(actor.name, m.id))}
              style={({ pressed }) => [styles.item, { opacity: pressed || busy ? 0.6 : 1 }]}>
              <Poster media={m} large />
              {on && (
                <View style={styles.on}>
                  <Icon name="check" size="sm" color={palette.dark.text} />
                </View>
              )}
              <Text variant="meta" muted numberOfLines={1}>
                {m.title}
              </Text>
            </Pressable>
          );
        }}
      />
    );
  return (
    <Sheet title={`Video for ${actor.name}`} onClose={onClose} tall>
      <Text muted>
        Its clips play at the top of their page, and its thumbnail is their picture. For a better picture, pause a video
        and press Set as face.
      </Text>
      {!!error && (
        <Text variant="meta" color={c.danger} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {!!actor.faceVersion && (
        <Button
          title="Stop using the chosen frame"
          variant="secondary"
          onPress={() => void choose(() => clearFace(actor.name))}
          disabled={busy}
        />
      )}
      {actor.portraitChosen && (
        <Button
          title="Choose the video automatically"
          variant="secondary"
          onPress={() => void choose(() => clearPortrait(actor.name))}
          disabled={busy}
        />
      )}
      {body}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lines: { gap: space.md, paddingBottom: space.lg },
  line: { gap: space.md },
  item: { flex: 1, maxWidth: '50%', gap: space.xs },
  on: {
    position: 'absolute',
    top: 6,
    right: 6,
    padding: space.xs,
    borderRadius: radius.sm,
    backgroundColor: scrim.badge,
  },
});
