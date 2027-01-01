import { Image } from 'expo-image';
import { VideoView, type VideoPlayer } from 'expo-video';
import { Pressable, StyleSheet, View } from 'react-native';

import { authedSource } from '@/api/client';
import { absolute, type VideoShortItem } from '@/api/shorts';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { filingOf } from '@/library/kinds';
import { openDetails, playVideo } from '@/nav';
import { fill, palette, scrim, space } from '@/theme/theme';

import { Rail, RAIL_SPACE } from './Rail';
import { Who } from './Who';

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
    playVideo(item.mediaId, Math.floor((item.startMs + offset) / 1000));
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
      {player && <VideoView player={player} style={fill} contentFit="contain" nativeControls={false} />}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => {
          haptic.tap();
          onToggleMute();
        }}
        accessibilityRole="button"
        accessibilityLabel={muted ? 'Turn sound on' : 'Turn sound off'}
      />
      <View
        style={[styles.bottom, { paddingBottom: bottomInset + space.lg, backgroundImage: scrim.up }]}
        pointerEvents="box-none">
        <View style={styles.caption} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.title}. Details`}
            onPress={() => openDetails(item.mediaId)}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <Text variant="title" color={c.text} numberOfLines={2}>
              {item.title}
            </Text>
          </Pressable>
          <Who names={item.actors} filing={filingOf(item)} />
          <Button title="Watch from here" icon="play" onPress={fromHere} dark />
        </View>
      </View>
      <Rail item={item} bottom={bottomInset + space.lg} sound={{ muted, onToggle: onToggleMute }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', backgroundColor: c.bg, overflow: 'hidden' },
  caption: { alignItems: 'flex-start', gap: space.sm },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingLeft: space.lg,
    paddingRight: RAIL_SPACE + space.md,
    paddingTop: space.xxl * 2,
  },
});
