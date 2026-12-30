import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

const web = Platform.OS === 'web';

/**
 * Filling the screen without giving up our own controls. On a phone that means turning the
 * picture, even with the phone's own rotation lock on, and it stays that way: `locked`. Unlocked, the
 * player follows how the phone is held.
 * In a browser it is the page's full-screen mode.
 */
export function useFullscreen() {
  const { width, height } = useWindowDimensions();
  const [locked, setLocked] = useState<'landscape' | 'portrait_up'>();
  const [browserFull, setBrowserFull] = useState(false);
  useEffect(() => {
    if (!web) return;
    const on = () => setBrowserFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => {
      document.removeEventListener('fullscreenchange', on);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  const active = web ? browserFull : width > height;
  const toggle = () => {
    if (!web) setLocked(active ? 'portrait_up' : 'landscape');
    else if (active) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  };
  const label = web ? (active ? 'Exit full screen' : 'Full screen') : active ? 'Turn to portrait' : 'Turn to landscape';
  /** Keep it the way it is now, or let it turn with the phone again. */
  const toggleLock = () => setLocked(locked ? undefined : active ? 'landscape' : 'portrait_up');
  return { active, toggle, label, orientation: locked ?? ('default' as const), locked: !!locked, toggleLock };
}

export type Fullscreen = ReturnType<typeof useFullscreen>;
