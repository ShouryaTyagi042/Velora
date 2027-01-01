import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { authedSource } from '@/api/client';
import { thumbnailUrl, type Media } from '@/api/media';
import { formatTime } from '@/hooks/usePlayerStatus';
import { useMarks } from '@/marks';
import { PreviewOverlay } from '@/preview/PreviewProvider';
import { motion, palette, radius, scrim, space, useColors, useReduceMotion } from '@/theme/theme';

import { Icon } from './Icon';
import { Pop } from './IconMotion';
import { MediaLoop } from './MediaLoop';
import { OnPicture } from './OnPicture';
import { ProgressBar } from './ProgressBar';
import { Text } from './Text';

/** The card/detail image: the thumbnail when there is one, a kind icon while pending or on error. */
export function Poster({
  media,
  style,
  large,
  previewKey = media.id,
  resume,
  live,
  words,
  saved,
  sound,
}: {
  media: Media;
  style?: ViewStyle;
  large?: boolean;
  previewKey?: string;
  /** Pressing it plays: say so. */
  resume?: boolean;
  /** Play its clips over the picture. */
  live?: boolean;
  /** Say what it is on the picture itself, instead of only its length. */
  words?: { title: string; detail?: string };
  /** Show whether it is on Favourites and Watch later, in the top corner. */
  saved?: boolean;
  /** Its clips are heard. Missing: the setting for cards decides. */
  sound?: boolean;
}) {
  const c = useColors();
  const reduce = useReduceMotion();
  // What this session changed wins over what the list said when it loaded.
  const mark = useMarks().get(media.id);
  const favorite = saved && (mark?.favorite ?? !!media.favorite);
  const later = saved && (mark?.watchLater ?? !!media.watchLater);
  // Counts of times each was put on since the card showed: a badge added now springs in, one the
  // card came with does not. Adjusted while rendering, as React suggests for state following props.
  const [was, setWas] = useState({ favorite, later, added: { favorite: 0, later: 0 } });
  if (was.favorite !== favorite || was.later !== later)
    setWas({
      favorite,
      later,
      added: {
        favorite: was.added.favorite + (favorite && !was.favorite ? 1 : 0),
        later: was.added.later + (later && !was.later ? 1 : 0),
      },
    });
  const added = was.added;
  const uri = thumbnailUrl(media);
  const [failed, setFailed] = useState<string>();
  const aspect = media.kind === 'video' ? 16 / 9 : 2 / 3;
  const pending = media.kind === 'video' && !media.video?.hasThumbnail && !media.unreadable;
  const length = media.video && (
    <Text variant="caption" color={palette.dark.text} style={styles.tabular}>
      {formatTime(media.video.durationMs / 1000)}
    </Text>
  );
  return (
    <View style={[styles.frame, { aspectRatio: aspect, backgroundColor: c.surfaceAlt }, style]}>
      {uri && failed !== uri ? (
        <Image
          source={authedSource(uri)}
          // A finished film steps back, so what is left to see stands out.
          style={[StyleSheet.absoluteFill, !large && media.progress?.completed && styles.seen]}
          contentFit="cover"
          cachePolicy="disk"
          transition={reduce ? 0 : motion.fast}
          onError={() => setFailed(uri)}
          accessible={false}
        />
      ) : (
        <View style={styles.center}>
          <Icon name={media.kind} size={large ? 'xl' : 'lg'} color={c.textMuted} />
          {pending && (
            <Text variant="caption" muted style={styles.middle}>
              Preparing preview…
            </Text>
          )}
          {media.unreadable && (
            <Text variant="caption" muted style={styles.middle}>
              Can’t read this file
            </Text>
          )}
        </View>
      )}
      {live && (
        <View style={styles.loop} pointerEvents="none">
          <MediaLoop media={media} sound={sound} />
        </View>
      )}
      <PreviewOverlay previewKey={previewKey} />
      {resume && media.kind === 'video' && (
        // In the corner: the middle of the picture is what the film is recognised by.
        <View style={styles.play} pointerEvents="none">
          <Icon name="play" color={palette.dark.text} />
        </View>
      )}
      {(favorite || later) && (
        <View style={styles.saved} pointerEvents="none">
          {favorite && (
            <Pop run={added.favorite} style={styles.mark}>
              <Icon name="favoriteOn" size="sm" color={palette.dark.text} label="Favourite" />
            </Pop>
          )}
          {later && (
            <Pop run={added.later} style={styles.mark}>
              <Icon name="laterOn" size="sm" color={palette.dark.text} label="Watch later" />
            </Pop>
          )}
        </View>
      )}
      {!large && media.progress?.completed && (
        <View style={[styles.badge, styles.done]}>
          <Icon name="check" size="sm" color={palette.dark.text} />
        </View>
      )}
      {words ? (
        <OnPicture {...words} end={length} />
      ) : (
        !large && !resume && length && <View style={[styles.badge, styles.length]}>{length}</View>
      )}
      <ProgressBar media={media} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', borderRadius: radius.sm, overflow: 'hidden' },
  // A pixel over every edge: a height that isn't whole leaves a line of the picture showing.
  loop: { position: 'absolute', top: -1, left: -1, right: -1, bottom: -1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs },
  middle: { textAlign: 'center' },
  seen: { opacity: 0.45 },
  play: {
    position: 'absolute',
    left: space.sm,
    bottom: space.sm + space.xs,
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: scrim.badge,
  },
  badge: { position: 'absolute', right: 6, borderRadius: radius.sm, backgroundColor: scrim.badge },
  done: { top: 6, padding: space.xs },
  saved: { position: 'absolute', top: 6, left: 6, flexDirection: 'row', gap: space.xs },
  mark: { borderRadius: radius.sm, backgroundColor: scrim.badge, padding: space.xs },
  length: { bottom: 6, paddingHorizontal: 5, paddingVertical: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
});
