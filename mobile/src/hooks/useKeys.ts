import { useEffect, useEffectEvent } from 'react';
import { Platform } from 'react-native';

/**
 * Keyboard shortcuts in the browser; does nothing on a phone. Return true when the key was used,
 * which stops the page from also scrolling. Typing in a field and browser shortcuts are left alone.
 */
export function useKeys(onKey: (key: string) => boolean) {
  const handle = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.target as HTMLElement | null;
    if (el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA') return;
    // Space and Enter on a focused button press that button.
    if ((e.key === ' ' || e.key === 'Enter') && el?.closest?.('[role=button],button,a')) return;
    if (onKey(e.key.length === 1 ? e.key.toLowerCase() : e.key)) e.preventDefault();
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const listener = (e: KeyboardEvent) => handle(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
