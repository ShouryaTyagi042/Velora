import { useEffect, useRef } from 'react';
import { Platform, Pressable, type GestureResponderEvent } from 'react-native';

import { fill } from '@/theme/theme';

const DOUBLE_MS = 280;
/** Once skipping, taps can come a little slower and still count. */
const BURST_MS = 600;

type Props = {
  width: number;
  controls: boolean;
  onToggleControls: () => void;
  onTogglePlay: () => void;
  onSkip: (direction: 1 | -1) => void;
  onFullscreen: () => void;
};

/** A mouse click means something else than a finger tap: ask the browser which it was. */
function byMouse(e: GestureResponderEvent): boolean {
  return Platform.OS === 'web' && (e.nativeEvent as unknown as { pointerType?: string }).pointerType === 'mouse';
}

/**
 * The picture itself. Finger: tap shows or hides the controls, double-tap on the left or right
 * third skips, and more taps keep skipping. Mouse: click plays or pauses, double-click goes
 * full screen.
 */
export function TapLayer({ width, controls, onToggleControls, onTogglePlay, onSkip, onFullscreen }: Props) {
  const last = useRef({ at: 0, zone: 0, burst: false });
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pending.current), []);

  const onPress = (e: GestureResponderEvent) => {
    const now = Date.now();
    const x = e.nativeEvent.pageX;
    const mouse = byMouse(e);
    const zone = mouse ? 0 : x < width / 3 ? -1 : x > (width * 2) / 3 ? 1 : 0;
    const prev = last.current;
    const again = now - prev.at < (prev.burst ? BURST_MS : DOUBLE_MS) && prev.zone === zone;
    clearTimeout(pending.current);

    if (mouse) {
      last.current = { at: again ? 0 : now, zone, burst: false };
      if (again) {
        onTogglePlay(); // undo the first click
        onFullscreen();
      } else onTogglePlay();
      return;
    }
    if (again && zone !== 0) {
      last.current = { at: now, zone, burst: true };
      onSkip(zone as 1 | -1);
      return;
    }
    last.current = { at: now, zone, burst: false };
    // Only the outer thirds wait to see whether a second tap is coming.
    if (zone === 0) onToggleControls();
    else pending.current = setTimeout(onToggleControls, DOUBLE_MS);
  };

  return (
    <Pressable
      style={fill}
      onPress={onPress}
      focusable={false}
      accessibilityRole="button"
      accessibilityLabel={controls ? 'Hide controls' : 'Show controls'}
    />
  );
}
