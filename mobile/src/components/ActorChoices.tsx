import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Actor, ActorTag } from '@/api/media';
import { haptic } from '@/haptics';
import { radius, space, type Colors } from '@/theme/theme';

import { ActorPortrait } from './ActorPortrait';
import { messageFor } from './ErrorView';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  /** Who is in the video. */
  actors: ActorTag[];
  /** Everyone, for their pictures. */
  people?: Actor[];
  c: Colors;
  /** Pressing someone does this for them; several can be pressed, one after another. */
  onChoose: (name: string) => Promise<unknown>;
  /** Already so before anything was pressed. */
  isDone?: (name: string) => boolean;
  doneText: string;
};

/** The people in a video, to make something of it theirs. */
export function ActorChoices({ actors, people, c, onChoose, isDone, doneText }: Props) {
  const [busy, setBusy] = useState<string>();
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string>();
  const choose = async (name: string) => {
    if (busy) return;
    setBusy(name);
    setError(undefined);
    try {
      await onChoose(name);
      haptic.success();
      setDone((d) => new Set([...d, name]));
    } catch (e) {
      setError(messageFor(e instanceof Error ? e : new Error(String(e))).title);
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <View>
      {!!error && (
        <Text color={c.danger} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {actors.map(({ name }) => {
        const set = done.has(name) || !!isDone?.(name);
        return (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityLabel={set ? `${name}. ${doneText}` : name}
            aria-busy={busy === name}
            disabled={!!busy || set}
            onPress={() => void choose(name)}
            style={({ pressed }) => [styles.person, { opacity: pressed || busy === name ? 0.6 : 1 }]}>
            <ActorPortrait
              actor={people?.find((a) => a.name === name) ?? { name, videoCount: 0, durationMs: 0 }}
              size="tile"
              style={styles.portrait}
            />
            <View style={styles.flex}>
              <Text variant="label" color={c.text} numberOfLines={1}>
                {name}
              </Text>
              {set && (
                <Text variant="meta" color={c.textMuted}>
                  {doneText}
                </Text>
              )}
            </View>
            {set && <Icon name="check" color={c.accent} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64 },
  portrait: { width: 39, height: 52, borderRadius: radius.sm },
});
