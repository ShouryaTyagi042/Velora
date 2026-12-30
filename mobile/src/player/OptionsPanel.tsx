import type { AudioTrack, SubtitleTrack, VideoPlayer } from 'expo-video';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { hitTarget, palette, radius, space } from '@/theme/theme';

import { Panel } from './Panel';

const c = palette.dark;
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

const setSubtitle = (p: VideoPlayer, t: SubtitleTrack | null) => {
  p.subtitleTrack = t;
};
const setAudio = (p: VideoPlayer, t: AudioTrack) => {
  p.audioTrack = t;
};

type Track = { id?: string; label: string; language: string; name?: string };
const keyOf = (t: Track | null) => (t ? (t.id ?? `${t.language}:${t.name ?? t.label}`) : 'off');
const nameOf = (t: Track) => t.name || t.label || t.language || 'Unnamed track';

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={selected}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.choice, { opacity: pressed ? 0.6 : 1 }]}>
      <Text color={c.text} style={styles.flex} numberOfLines={1}>
        {label}
      </Text>
      {selected && <Icon name="check" size="sm" color={c.accent} />}
    </Pressable>
  );
}

/**
 * Speed, and the tracks inside the file. Mounted when opened: the tracks are known by then.
 */
export function OptionsPanel({
  player,
  rate,
  onRate,
  onClose,
}: {
  player: VideoPlayer;
  rate: number;
  onRate: (r: number) => void;
  onClose: () => void;
}) {
  const [subtitles] = useState(() => player.availableSubtitleTracks ?? []);
  const [audio] = useState(() => player.availableAudioTracks ?? []);
  const [subtitle, chooseSubtitle] = useState<Track | null>(() => player.subtitleTrack);
  const [voice, chooseVoice] = useState<Track | null>(() => player.audioTrack);

  return (
    <Panel title="Playback options" onClose={onClose}>
      <Text variant="label" color={c.textMuted}>
        Speed
      </Text>
      <View style={styles.rates} accessibilityRole="radiogroup">
        {RATES.map((r) => (
          <Pressable
            key={r}
            accessibilityRole="radio"
            accessibilityLabel={`${r} times speed`}
            aria-checked={r === rate}
            onPress={() => {
              haptic.tap();
              onRate(r);
            }}
            style={({ pressed }) => [
              styles.rate,
              { backgroundColor: r === rate ? c.primary : c.surfaceAlt, opacity: pressed ? 0.75 : 1 },
            ]}>
            <Text variant="caption" color={r === rate ? c.primaryText : c.text}>
              {r}×
            </Text>
          </Pressable>
        ))}
      </View>

      <Text variant="label" color={c.textMuted} style={styles.section}>
        Subtitles
      </Text>
      {subtitles.length === 0 ? (
        <Text color={c.textMuted}>
          {Platform.OS === 'web' ? 'Subtitles aren’t available in the browser.' : 'This file has no subtitles in it.'}
        </Text>
      ) : (
        [null, ...subtitles].map((t) => (
          <Choice
            key={keyOf(t)}
            label={t ? nameOf(t) : 'Off'}
            selected={keyOf(t) === keyOf(subtitle)}
            onPress={() => {
              chooseSubtitle(t);
              setSubtitle(player, t);
            }}
          />
        ))
      )}

      {audio.length > 1 && (
        <>
          <Text variant="label" color={c.textMuted} style={styles.section}>
            Audio
          </Text>
          {audio.map((t) => (
            <Choice
              key={keyOf(t)}
              label={nameOf(t)}
              selected={keyOf(t) === keyOf(voice)}
              onPress={() => {
                chooseVoice(t);
                setAudio(player, t);
              }}
            />
          ))}
        </>
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { marginTop: space.md },
  rates: { flexDirection: 'row', gap: space.xs },
  rate: {
    flex: 1,
    height: hitTarget,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choice: { flexDirection: 'row', alignItems: 'center', minHeight: hitTarget, gap: space.sm },
});
