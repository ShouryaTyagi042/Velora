import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { fill, hitTarget, motion, palette, radius, space } from '@/theme/theme';

const c = palette.dark;

/**
 * Something to choose over the film: a sheet from the bottom on an upright phone, a panel at the side
 * otherwise, so the picture stays in view. Not a Modal: those don't turn with the phone.
 */
export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const upright = height > width;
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
            ? [styles.sheet, { paddingBottom: insets.bottom + space.md, maxHeight: height * 0.6 }]
            : [styles.side, { paddingRight: insets.right + space.md, paddingTop: insets.top + space.sm }],
        ]}>
        <View style={styles.head}>
          <Text variant="headline" color={c.text} accessibilityRole="header" style={styles.flex}>
            {title}
          </Text>
          <IconButton icon="close" label="Close" onPress={onClose} color={c.text} />
        </View>
        <ScrollView contentContainerStyle={styles.body}>{children}</ScrollView>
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
  body: { gap: space.sm, paddingBottom: space.lg },
});
