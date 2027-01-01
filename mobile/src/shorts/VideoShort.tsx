import { Image } from 'expo-image';
import { VideoView } from 'expo-video';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import { authedSource } from '@/api/client';
import { absolute, type VideoShortItem } from '@/api/shorts';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { filingOf } from '@/library/kinds';
import { openDetails, playVideo } from '@/nav';
import { palette, scrim, space } from '@/theme/theme';

import { Rail, RAIL_SPACE } from './Rail';
import { Segments } from './Segments';
import type { ClipStep, ShortView } from './useShortsPool';
import { Who } from './Who';

/** How far a finger goes sideways before it is a swipe, and before it lets go to change the clip. */
const SWIPE_START = 16;
const SWIPE_GOES = 60;
const SWIPE_FLING = 500;

const c = palette.dark;

type Props = {
  item: VideoShortItem;
  /** Its players: the one showing, and under it the next and previous clips, waiting. */
  views: ShortView[];
  /** Which of the film's clips is showing. */
  step: ClipStep | null;
  /** Swiped sideways: on (1) or back (-1) a clip. */
  onStep: (by: 1 | -1) => void;
  height: number;
  topInset: number;
  muted: boolean;
  onToggleMute: () => void;
  bottomInset: number;
};

/** A film's clips, one after another: letterboxed over its own blurred poster, so any aspect ratio fills the screen. */
export function VideoShort({ item, views, step, onStep, height, topInset, muted, onToggleMute, bottomInset }: Props) {
  const player = views.find((v) => v.shown)?.player ?? null;
  const many = (step?.count ?? 0) > 1;
  const stepBy = (by: 1 | -1) => {
    haptic.tap();
    onStep(by);
  };
  const swipe = usePanGesture({
    enabled: many,
    // Sideways only: up and down is the feed's.
    activeOffsetX: [-SWIPE_START, SWIPE_START],
    failOffsetY: [-SWIPE_START, SWIPE_START],
    onDeactivate: (e) => {
      'worklet';
      const by =
        e.translationX < -SWIPE_GOES || e.velocityX < -SWIPE_FLING
          ? 1
          : e.translationX > SWIPE_GOES || e.velocityX > SWIPE_FLING
            ? -1
            : 0;
      if (by !== 0) scheduleOnRN(stepBy, by);
    },
  });
  const fromHere = () => {
    const offset = player ? player.currentTime * 1000 : 0;
    player?.pause();
    haptic.impact();
    playVideo(item.mediaId, Math.floor(((step?.clip.startMs ?? item.startMs) + offset) / 1000));
  };
  return (
    <GestureDetector gesture={swipe}>
      <View style={[styles.root, { height }]}>
        <Image
          source={authedSource(absolute(item.thumbnailUrl))}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={40}
          accessible={false}
        />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} />
        {/* Their own layer: the one on top is on top of the other only, not of the buttons. */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {views.map((v) => (
            <VideoView
              key={v.key}
              player={v.player}
              // The one waiting stays drawn, on its first frame, so taking over shows no loading.
              style={[StyleSheet.absoluteFill, { opacity: v.shown ? 1 : 0, zIndex: v.shown ? 1 : 0 }]}
              contentFit="contain"
              nativeControls={false}
              surfaceType="textureView" // a SurfaceView ignores opacity on Android
            />
          ))}
        </View>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            haptic.tap();
            onToggleMute();
          }}
          accessibilityRole="button"
          accessibilityLabel={muted ? 'Turn sound on' : 'Turn sound off'}
          accessibilityHint={many ? 'Swipe left or right for another part of the film' : undefined}
          accessibilityActions={many ? [{ name: 'increment' }, { name: 'decrement' }] : undefined}
          onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        />
        {step && <Segments count={step.count} at={step.at} top={topInset + space.sm} player={player} />}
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
    </GestureDetector>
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
