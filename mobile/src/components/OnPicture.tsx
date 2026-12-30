import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { palette, scrim, space } from '@/theme/theme';

import { Text } from './Text';

type Props = {
  title: string;
  detail?: string;
  /** At the right of the second line: a film's length. */
  end?: ReactNode;
};

/** What a large card says, at the foot of its picture. The picture stays whole above it. */
export function OnPicture({ title, detail, end }: Props) {
  const c = palette.dark; // always over a picture
  return (
    <View style={[styles.words, { backgroundImage: scrim.up }]} pointerEvents="none">
      <Text variant="section" color={c.text} numberOfLines={2}>
        {title}
      </Text>
      {(!!detail || !!end) && (
        <View style={styles.line}>
          <Text variant="meta" color={c.text} numberOfLines={1} style={styles.detail}>
            {detail}
          </Text>
          {end}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  words: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -1, // rounding must not leave a line of picture under it
    paddingHorizontal: space.md,
    paddingTop: space.xxxl,
    paddingBottom: space.md + 1,
    gap: 2,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  detail: { flex: 1 },
});
