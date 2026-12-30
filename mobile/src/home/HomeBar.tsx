import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { TextTabs } from '@/components/TextTabs';
import { motion, palette, radius, scrim, space, useColors, useGutter, useReduceMotion } from '@/theme/theme';

import { HOME_VIEWS, type HomeView } from './views';

const HEIGHT = 52;

/** What the bar covers, for content that starts below it. */
export function useHomeBarHeight(): number {
  return useSafeAreaInsets().top + HEIGHT;
}

type Props = {
  /** On a bar of its own; otherwise straight on the film. */
  solid: boolean;
  view: HomeView;
  onView: (v: HomeView) => void;
  onRefresh?: () => void;
};

/**
 * The parts of Home, and Settings. One set of buttons throughout, so a press or a screen reader's
 * place is never lost.
 */
export function HomeBar({ solid, view, onView, onRefresh }: Props) {
  const c = useColors();
  const gutter = useGutter();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const shown = useSharedValue(solid ? 1 : 0);
  useEffect(() => {
    shown.value = withTiming(solid ? 1 : 0, { duration: reduce ? 0 : motion.normal });
  }, [shown, solid, reduce]);
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));
  const tint = solid ? c.textMuted : palette.dark.text;
  const round = [styles.button, !solid && { backgroundColor: scrim.badge }];
  return (
    <View
      style={[styles.bar, { height: insets.top + HEIGHT, paddingTop: insets.top, paddingHorizontal: gutter }]}
      pointerEvents="box-none">
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: c.glassBarFallback }, fade]}
        pointerEvents={solid ? 'auto' : 'none'}
      />
      <View style={styles.tabs} pointerEvents="box-none">
        <TextTabs tabs={HOME_VIEWS} value={view} onChange={onView} color={solid ? undefined : palette.dark.text} />
      </View>
      {/* A browser has no pull to refresh. */}
      {Platform.OS === 'web' && onRefresh && (
        <View style={round}>
          <IconButton icon="refresh" label="Refresh" onPress={onRefresh} color={tint} />
        </View>
      )}
      <View style={round}>
        <IconButton icon="settings" label="Settings" onPress={() => router.push('/settings')} color={tint} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tabs: { flex: 1, flexDirection: 'row' },
  button: { borderRadius: radius.pill },
});
