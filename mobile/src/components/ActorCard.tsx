import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Actor } from '@/api/media';
import { plural } from '@/format';
import { WORDS } from '@/library/kinds';
import { openActor } from '@/nav';
import { radius, space, useWide } from '@/theme/theme';

import { ActorPortrait } from './ActorPortrait';
import { Carousel } from './Carousel';
import { ClipLoop } from './ClipLoop';
import { OnPicture } from './OnPicture';
import { Skeleton } from './Skeleton';
import { Text } from './Text';

/** Upright where films lie flat, so a person is never taken for a video. */
const ASPECT = 3 / 4;
/** One to a row: the shape of their picture on their own page. */
const LARGE_ASPECT = 1.1;

/** Width of the picture in a list. */
const ROW_PORTRAIT = 54;

type CardProps = {
  actor: Actor;
  width: number;
  /** Play these over the picture, one after another. */
  clips?: string[];
  /** One to a row, the name on the picture. */
  large?: boolean;
};

/** A person, or a series: their picture, their name, how many videos. Opens their page. */
export const ActorCard = memo(function ActorCard({ actor, width, clips, large }: CardProps) {
  const filing = actor.series ? 'series' : 'actor';
  const count = plural(actor.videoCount, WORDS[filing].video);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${actor.name}, ${count}`}
      onPress={() => openActor(actor.name, filing)}
      style={({ pressed }) => ({ width, opacity: pressed ? 0.75 : 1 })}>
      <ActorPortrait
        actor={actor}
        size={large ? 'page' : 'card'}
        // Whole pixels: a fraction leaves a line of the picture showing under the clip.
        style={{ width, height: Math.round(width / (large ? LARGE_ASPECT : ASPECT)) }}>
        {clips && clips.length > 0 && <ClipLoop clips={clips} />}
        {large && <OnPicture title={actor.name} detail={count} />}
      </ActorPortrait>
      {!large && (
        <>
          <Text variant="label" numberOfLines={1} style={styles.name}>
            {actor.name}
          </Text>
          <Text variant="meta" muted>
            {count}
          </Text>
        </>
      )}
    </Pressable>
  );
});

/** The same as a line of a list. */
export const ActorRow = memo(function ActorRow({ actor, width }: { actor: Actor; width: number }) {
  const filing = actor.series ? 'series' : 'actor';
  const count = plural(actor.videoCount, WORDS[filing].video);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${actor.name}, ${count}`}
      onPress={() => openActor(actor.name, filing)}
      style={({ pressed }) => [styles.line, { width, opacity: pressed ? 0.75 : 1 }]}>
      <ActorPortrait actor={actor} size="tile" style={styles.small} />
      <View style={styles.words}>
        <Text variant="label" numberOfLines={1}>
          {actor.name}
        </Text>
        <Text variant="meta" muted>
          {count}
        </Text>
      </View>
    </Pressable>
  );
});

function useCardWidth() {
  return useWide() ? 176 : 132;
}

export function ActorCarousel({
  title,
  actors,
  action,
  clips,
  trailing,
}: {
  title: string;
  actors: Actor[];
  action?: { title: string; onPress: () => void };
  /** Their clips by name, for when the row is live. */
  clips?: Map<string, string[]>;
  trailing?: ReactNode;
}) {
  const width = useCardWidth();
  return (
    <Carousel
      title={title}
      items={actors}
      keyOf={(a) => a.name}
      itemWidth={width}
      render={(a, live) => <ActorCard actor={a} width={width} clips={live ? clips?.get(a.name) : undefined} />}
      action={action}
      trailing={trailing}
    />
  );
}

/** The row before it arrives, the same height. */
export function ActorRowSkeleton() {
  const width = useCardWidth();
  return (
    <View style={styles.row}>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <View key={i} style={{ width, gap: space.sm }}>
          <Skeleton width="100%" aspectRatio={ASPECT} />
          <Skeleton width="70%" height={14} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  name: { marginTop: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  small: { width: ROW_PORTRAIT, aspectRatio: ASPECT, borderRadius: radius.sm },
  words: { flex: 1 },
  row: { flexDirection: 'row', gap: space.md, overflow: 'hidden' },
});
