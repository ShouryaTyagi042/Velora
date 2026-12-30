import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { setFace, type ActorTag } from '@/api/media';
import { ActorPortrait } from '@/components/ActorPortrait';
import { messageFor } from '@/components/ErrorView';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { useActors } from '@/hooks/useActors';
import { fill, hitTarget, motion, palette, radius, space } from '@/theme/theme';

const c = palette.dark;

type Props = {
  mediaId: string;
  /** Where the film is paused, in seconds. */
  at: number;
  actors: ActorTag[];
  onClose: () => void;
};

/**
 * Whose picture the paused frame becomes. Not a Modal: those don't turn with the phone, and the
 * frame should stay in view. Pressing someone sets it, and it can be pressed for someone else too.
 */
export function FacePanel({ mediaId, at, actors, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const upright = height > width;
  const people = useActors();
  const [busy, setBusy] = useState<string>();
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string>();
  const choose = async (name: string) => {
    if (busy) return;
    setBusy(name);
    setError(undefined);
    try {
      await setFace(name, mediaId, Math.round(at * 1000));
      haptic.success();
      setDone((d) => new Set([...d, name]));
      people.refetch();
    } catch (e) {
      setError(messageFor(e instanceof Error ? e : new Error(String(e))).title);
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <View style={fill}>
      <Pressable
        style={fill}
        onPress={onClose}
        focusable={false}
        accessibilityRole="button"
        accessibilityLabel="Close"
      />
      <Animated.View
        entering={FadeIn.duration(motion.fast)}
        accessibilityViewIsModal
        style={[
          styles.panel,
          upright
            ? [styles.sheet, { paddingBottom: insets.bottom + space.md, maxHeight: height * 0.5 }]
            : [styles.side, { paddingRight: insets.right + space.md, paddingTop: insets.top + space.sm }],
        ]}>
        <View style={styles.head}>
          <Text variant="headline" color={c.text} accessibilityRole="header" style={styles.flex}>
            Use this frame as the face of
          </Text>
          <IconButton icon="close" label="Close" onPress={onClose} color={c.text} />
        </View>
        {!!error && (
          <Text color={c.danger} accessibilityRole="alert">
            {error}
          </Text>
        )}
        <ScrollView contentContainerStyle={styles.body}>
          {actors.map(({ name }) => {
            const set = done.has(name);
            return (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityLabel={set ? `${name}. Picture set` : name}
                aria-busy={busy === name}
                disabled={!!busy || set}
                onPress={() => void choose(name)}
                style={({ pressed }) => [styles.person, { opacity: pressed || busy === name ? 0.6 : 1 }]}>
                <ActorPortrait
                  actor={people.actors?.find((a) => a.name === name) ?? { name, videoCount: 0, durationMs: 0 }}
                  size="tile"
                  style={styles.portrait}
                />
                <View style={styles.flex}>
                  <Text variant="label" color={c.text} numberOfLines={1}>
                    {name}
                  </Text>
                  {set && (
                    <Text variant="meta" color={c.textMuted}>
                      Picture set
                    </Text>
                  )}
                </View>
                {set && <Icon name="check" color={c.accent} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  panel: { position: 'absolute', backgroundColor: c.surface, paddingHorizontal: space.lg },
  sheet: {
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: space.sm,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  side: { top: 0, right: 0, bottom: 0, width: 340 },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: hitTarget },
  body: { paddingVertical: space.sm },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64 },
  portrait: { width: 39, height: 52, borderRadius: radius.sm },
});
