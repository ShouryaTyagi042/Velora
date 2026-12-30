import { useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

import { hitTarget, palette, radius, scrim, space } from '@/theme/theme';

import { Text } from './Text';

const c = palette.dark; // always over a picture
const THUMB = 14;

type Props = {
  value: number;
  min?: number;
  max: number;
  /** How far is downloaded, in the same unit. */
  buffered?: number;
  /** One accessibility step (a swipe up or down in VoiceOver). */
  step: number;
  label: string;
  format: (v: number) => string;
  /** While dragging, then null once the finger lifts. */
  onScrub?: (v: number | null) => void;
  /** Once per gesture, where the finger lifted. */
  onCommit: (v: number) => void;
  /** Report every move through onCommit too (volume). */
  live?: boolean;
  /** Show the value above the thumb while dragging. */
  bubble?: boolean;
  /** A picture of the value, above it in the bubble. */
  preview?: { width: number; render: (v: number) => React.ReactNode };
  style?: StyleProp<ViewStyle>;
};

/**
 * A slider for time, pages and volume: tap or drag anywhere on a full-height touch area, the
 * downloaded part shown behind, the value above the thumb while dragging.
 */
export function Scrubber({
  value,
  min = 0,
  max,
  buffered,
  step,
  label,
  format,
  onScrub,
  onCommit,
  live,
  bubble,
  preview,
  style,
}: Props) {
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const left = useRef(0);
  const span = Math.max(max - min, 0.001);
  const clamp = (v: number) => Math.min(Math.max(v, min), max);
  const at = (e: GestureResponderEvent) =>
    clamp(min + ((e.nativeEvent.pageX - left.current) / Math.max(width, 1)) * span);

  const move = (v: number) => {
    setDrag(v);
    onScrub?.(v);
    if (live) onCommit(v);
  };
  const end = (v: number | null) => {
    setDrag(null);
    if (v !== null) onCommit(v);
    onScrub?.(null);
  };

  const shown = clamp(drag ?? value);
  const f = (shown - min) / span;
  const whole = (v: number) => (span > 1 ? Math.round(v) : v);
  const bubbleWidth = preview ? preview.width + 2 * space.xs : 72;
  const pct = (n: number) => `${Math.min(Math.max(n, 0), 1) * 100}%` as const;
  return (
    <View
      style={[styles.touch, style]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        // Children ignore touches, so locationX is measured from this view's left edge.
        left.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
        move(at(e));
      }}
      onResponderMove={(e) => move(at(e))}
      onResponderRelease={(e) => end(at(e))}
      onResponderTerminate={() => end(null)}
      accessible
      focusable
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      // aria-*, not accessibilityValue: the web build only reads these, and native reads both.
      aria-valuemin={min}
      aria-valuemax={whole(max)}
      aria-valuenow={whole(shown)}
      aria-valuetext={format(shown)}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onCommit(clamp(value + (e.nativeEvent.actionName === 'increment' ? step : -step)))}>
      <View pointerEvents="none" style={[styles.track, drag !== null && styles.trackActive]}>
        {buffered !== undefined && (
          <View style={[styles.bar, { width: pct((buffered - min) / span), backgroundColor: c.progressTrack }]} />
        )}
        <View style={[styles.bar, { width: pct(f), backgroundColor: c.accent }]} />
      </View>
      <View pointerEvents="none" style={[styles.thumb, { left: f * Math.max(width - THUMB, 0) }]} />
      {bubble && drag !== null && (
        <View
          pointerEvents="none"
          style={[
            styles.bubble,
            {
              width: bubbleWidth,
              left: Math.min(Math.max(f * width - bubbleWidth / 2, 0), Math.max(width - bubbleWidth, 0)),
            },
          ]}>
          {preview?.render(drag)}
          <Text variant="headline" color={c.text} style={styles.tabular}>
            {format(drag)}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  touch: { height: hitTarget, justifyContent: 'center' },
  track: { height: 4, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: c.progressTrack },
  trackActive: { height: 6 },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: radius.pill,
    backgroundColor: c.text,
  },
  bubble: {
    position: 'absolute',
    bottom: hitTarget,
    paddingVertical: space.xs,
    gap: space.xs,
    alignItems: 'center',
    borderRadius: radius.sm,
    backgroundColor: scrim.badge,
  },
  tabular: { fontVariant: ['tabular-nums'] },
});
