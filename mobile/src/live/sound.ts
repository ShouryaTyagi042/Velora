import { useEffect, useId, useSyncExternalStore } from 'react';

/**
 * Who may be heard: of the clips that want sound, the one that asked first, until it stops. Several
 * cards play at once, and all of them out loud would be noise. One that goes `first` (a film on
 * Home, whose sound was asked for by its own button) goes ahead of every card.
 */
let queue: string[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

/** Whether this one is heard now, while it `wants` to be. */
export function useSoundTurn(wants: boolean, first = false): boolean {
  const id = useId();
  useEffect(() => {
    if (!wants) return;
    queue = first ? [id, ...queue] : [...queue, id];
    emit();
    return () => {
      queue = queue.filter((x) => x !== id);
      emit();
    };
  }, [wants, first, id]);
  return useSyncExternalStore(subscribe, () => wants && queue[0] === id);
}
