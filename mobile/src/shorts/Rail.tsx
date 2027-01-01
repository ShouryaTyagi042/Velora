import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ShortItem } from '@/api/shorts';
import { MarkButton } from '@/components/MarkButton';
import { StackButton } from '@/components/StackButton';
import { TagSheet } from '@/components/TagSheet';
import { openDetails } from '@/nav';
import { palette, radius, scrim, space } from '@/theme/theme';

const c = palette.dark;
const COLORS = { off: c.text, on: c.accent };

/** How much room the words beside it leave. */
export const RAIL_SPACE = 84;

type Props = {
  item: ShortItem;
  bottom: number;
  /** Films have sound. */
  sound?: { muted: boolean; onToggle: () => void };
  /** Comics: other pages of the same comic. */
  shuffle?: { onPress: () => void; busy: boolean };
};

/** What can be done with a short without leaving it, down the right side where the thumb is. */
export function Rail({ item, bottom, sound, shuffle }: Props) {
  const [tagging, setTagging] = useState(false);
  const target = { id: item.mediaId, kind: item.kind, favorite: item.favorite, watchLater: item.watchLater };
  return (
    <View style={[styles.rail, { bottom }]}>
      <MarkButton item={target} mark="favorite" colors={COLORS} />
      <MarkButton item={target} mark="watchLater" colors={COLORS} short />
      <StackButton icon="tag" text="Tags" color={c.text} onPress={() => setTagging(true)} />
      {sound && (
        <StackButton
          icon={sound.muted ? 'mute' : 'sound'}
          text={sound.muted ? 'Muted' : 'Sound'}
          label={sound.muted ? 'Turn sound on' : 'Turn sound off'}
          color={c.text}
          onPress={sound.onToggle}
        />
      )}
      {shuffle && (
        <StackButton
          icon="shuffle"
          text="Pages"
          label="Show other pages of this comic"
          color={shuffle.busy ? c.textMuted : c.text}
          onPress={shuffle.busy ? () => {} : shuffle.onPress}
        />
      )}
      <StackButton icon="info" text="Details" color={c.text} onPress={() => openDetails(item.mediaId)} />
      {tagging && <TagSheet id={item.mediaId} onClose={() => setTagging(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    position: 'absolute',
    right: space.md,
    width: 68,
    paddingVertical: space.xs,
    borderRadius: radius.lg,
    backgroundColor: scrim.badge,
  },
});
