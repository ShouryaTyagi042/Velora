import { memo, useState } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import type { Media } from '@/api/media';
import { formatDuration, plural } from '@/format';
import { haptic } from '@/haptics';
import { useMarks } from '@/marks';
import { openDetails, playVideo, readComic } from '@/nav';
import { usePreview } from '@/preview/PreviewProvider';
import { useSpeaker } from '@/live/sound';
import { useSettings } from '@/settings/settings';
import { palette, radius, scrim, space, useColors } from '@/theme/theme';

import { ComicPeek } from './ComicPeek';
import { IconButton } from './IconButton';
import { hasSound } from './MediaLoop';
import { Poster } from './Poster';
import { Text } from './Text';

type Props = {
  media: Media;
  width: number;
  /** Needed when the same media can be on screen twice; defaults to its id. */
  previewKey?: string;
  /** Continue rows: the card goes straight back into the film or comic; details move to a button. */
  resume?: boolean;
  /** Whose page this is on: only the others are named. */
  on?: string;
  /** It plays, being at the front of the list that is live. */
  live?: boolean;
  /** One to a row: the title is on the picture. */
  large?: boolean;
  /**
   * What it does about sound while it plays. speaker: a button of its own on the picture, as a large
   * card in a library has. silent: never heard. Missing: the setting for cards decides.
   */
  sound?: 'speaker' | 'silent';
};

/** Where the user is in it when they've started, else who is in it or how long it is. */
function subtitleFor(m: Media, resume?: boolean, on?: string): string {
  const p = m.progress;
  if (p?.completed) return m.kind === 'video' ? 'Watched' : 'Read';
  if (p?.durationMs && p.positionMs) return `${formatDuration(p.durationMs - p.positionMs, true)} left`;
  if (p?.pageCount && (resume || (p.page ?? 0) > 1)) return `Page ${p.page ?? 1} of ${p.pageCount}`;
  if (m.kind === 'comic') return plural(m.comic?.pageCount ?? 0, 'page');
  const others = m.actors?.map((a) => a.name).filter((n) => n !== on) ?? [];
  return others.length > 0 ? `${on ? 'With ' : ''}${others.join(', ')}` : '';
}

/** What a card or a row does and says, whatever it looks like. */
function useItem({ media, previewKey = media.id, resume, on }: Omit<Props, 'width' | 'live' | 'large'>) {
  const preview = usePreview();
  const mark = useMarks().get(media.id);
  const video = media.kind === 'video';
  const subtitle = subtitleFor(media, resume, on);
  const open = () => {
    if (!resume) openDetails(media.id);
    else if (video) playVideo(media.id);
    else readComic(media.id, media.title, media.progress?.page);
  };
  const spoken = [
    resume && (video ? 'Resume' : 'Continue reading'),
    media.title,
    !resume && (video ? 'video' : 'comic'),
    subtitle,
    media.video && !resume && formatDuration(media.video.durationMs),
    media.unreadable && 'can’t be played',
    (mark?.favorite ?? media.favorite) && 'in Favourites',
    (mark?.watchLater ?? media.watchLater) && 'in Watch later',
  ];
  const previews = preview && media.video?.hasPreview;
  // A comic has no montage: held, its pages turn large over the screen instead.
  const [peeking, setPeeking] = useState(false);
  const peeks = media.kind === 'comic' && (media.comic?.pageCount ?? 0) > 0 && !media.unreadable;
  const longPress = previews
    ? () => preview.start(media, previewKey)
    : peeks
      ? () => {
          haptic.impact();
          setPeeking(true);
        }
      : undefined;
  return {
    subtitle,
    peek: peeking ? <ComicPeek media={media} onClose={() => setPeeking(false)} /> : null,
    press: {
      accessibilityRole: 'button',
      accessibilityLabel: spoken.filter(Boolean).join(', '),
      accessibilityHint: previews || peeks ? 'Press and hold to preview' : undefined,
      onPress: open,
      onLongPress: longPress,
      delayLongPress: 350,
    } satisfies PressableProps,
  };
}

function MediaCardImpl({ media, width, previewKey = media.id, resume, on, live, large, sound }: Props) {
  const c = useColors();
  const video = media.kind === 'video';
  const { subtitle, press, peek } = useItem({ media, previewKey, resume, on });
  const { cardSound } = useSettings();
  const speaker = useSpeaker(!!live && sound === 'speaker' && hasSound(media), cardSound);
  return (
    <View style={{ width }}>
      <Pressable {...press} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
        <Poster
          media={media}
          previewKey={previewKey}
          resume={resume}
          live={live}
          saved
          sound={sound === 'speaker' ? speaker.heard : sound === 'silent' ? false : undefined}
          words={large ? { title: media.title, detail: subtitle } : undefined}
        />
        {!large && (
          <Text variant="label" numberOfLines={2} style={[styles.title, resume && styles.beside]}>
            {media.title}
          </Text>
        )}
        {!large && subtitle !== '' && (
          <Text variant="meta" muted numberOfLines={1} style={styles.subtitle}>
            {subtitle}
          </Text>
        )}
      </Pressable>
      {sound === 'speaker' && live && hasSound(media) && (
        <View style={styles.speaker}>
          <IconButton
            icon={speaker.heard ? 'sound' : 'mute'}
            label={speaker.heard ? `Mute ${media.title}` : `Hear ${media.title}`}
            onPress={speaker.toggle}
            color={palette.dark.text}
            size="sm"
          />
        </View>
      )}
      {resume && (
        <View style={[styles.info, { top: (width * (video ? 9 : 3)) / (video ? 16 : 2) }]}>
          <IconButton
            icon="info"
            label={`Details for ${media.title}`}
            onPress={() => openDetails(media.id)}
            color={c.textMuted}
          />
        </View>
      )}
      {peek}
    </View>
  );
}

export const MediaCard = memo(MediaCardImpl);

/** Width of the picture in a row; a cover is upright, so narrower for about the same height. */
export const ROW_THUMB = { video: 128, comic: 52 } as const;

/** The same as a line of a list: a small picture, the title beside it. */
export const MediaRow = memo(function MediaRow({
  media,
  width,
  on,
  live,
}: Pick<Props, 'media' | 'width' | 'on' | 'live'>) {
  const { subtitle, press, peek } = useItem({ media, on });
  return (
    <Pressable {...press} style={({ pressed }) => [styles.row, { width, opacity: pressed ? 0.75 : 1 }]}>
      {peek}
      <View style={{ width: ROW_THUMB[media.kind] }}>
        <Poster media={media} live={live} sound={false} />
      </View>
      <View style={styles.words}>
        <Text variant="label" numberOfLines={2}>
          {media.title}
        </Text>
        {subtitle !== '' && (
          <Text variant="meta" muted numberOfLines={1} style={styles.subtitle}>
            {subtitle}
          </Text>
        )}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  title: { marginTop: space.sm },
  subtitle: { marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1 },
  beside: { paddingRight: space.xxl },
  info: { position: 'absolute', right: -space.sm },
  // The top corner of the picture the saved badges leave free.
  speaker: {
    position: 'absolute',
    top: space.xs,
    right: space.xs,
    borderRadius: radius.pill,
    backgroundColor: scrim.badge,
  },
});
