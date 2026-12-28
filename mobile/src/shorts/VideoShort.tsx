import { router } from 'expo-router';
import { Image } from 'expo-image';
import { VideoView, type VideoPlayer } from 'expo-video';
import { Pressable, StyleSheet, View } from 'react-native';

import { authedSource } from '@/api/client';
import { absolute, type VideoShortItem } from '@/api/shorts';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Surface } from '@/components/Surface';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { hitTarget, palette, radius, space } from '@/theme/theme';

const c = palette.dark;

type Props = {
  item: VideoShortItem;
  player: VideoPlayer | null;
  height: number;
  muted: boolean;
  onToggleMute: () => void;
  bottomInset: number;
};

/** A film clip: letterboxed over its own blurred poster, so any aspect ratio fills the screen. */
export function VideoShort({ item, player, height, muted, onToggleMute, bottomInset }: Props) {
  const fromHere = () => {
    const offset = player ? player.currentTime * 1000 : 0;
    player?.pause();
    haptic.impact();
    router.push({
      pathname: '/player/[id]',
      params: { id: item.mediaId, title: item.title, at: String(Math.floor((item.startMs + offset) / 1000)) },
    });
  };
  return (
    <View style={[styles.root, { height }]}>
      <Image
        source={authedSource(absolute(item.thumbnailUrl))}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        blurRadius={40}
        accessible={false}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} />
      {player && (
        <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />
      )}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => {
          haptic.tap();
          onToggleMute();
        }}
        accessibilityRole="button"
        accessibilityLabel={muted ? 'Unmute' : 'Mute'}
      />
      <View style={[styles.bottom, { paddingBottom: bottomInset + space.lg }]} pointerEvents="box-none">
        <View style={styles.flex} pointerEvents="none">
          <Text variant="title" color={c.text} numberOfLines={2}>
            {item.title}
          </Text>
        </View>
        <Surface role="control" dark style={styles.mute}>
          <Icon name={muted ? 'mute' : 'sound'} color={c.text} label={muted ? 'Muted' : 'Sound on'} />
        </Surface>
      </View>
      <View style={[styles.cta, { bottom: bottomInset + space.xxl + hitTarget }]}>
        <Button title="Watch from here" onPress={fromHere} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', backgroundColor: c.bg, overflow: 'hidden' },
  flex: { flex: 1 },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: space.lg,
    gap: space.md,
  },
  mute: {
    width: hitTarget,
    height: hitTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: { position: 'absolute', left: space.lg },
});
