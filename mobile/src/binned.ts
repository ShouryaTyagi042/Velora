import { useSyncExternalStore } from 'react';

/**
 * What this session moved to the bin, so every open screen drops it at once without reloading
 * (and losing its place). `restores` goes up when something came back: lists reload on it.
 */
type State = { ids: ReadonlySet<string>; restores: number };

const none: State = { ids: new Set(), restores: 0 };
let state = none;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

export const noteBinned = (id: string) => set({ ...state, ids: new Set([...state.ids, id]) });

export const noteRestored = (id: string) =>
  set({ ids: new Set([...state.ids].filter((x) => x !== id)), restores: state.restores + 1 });

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useBinned = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => none,
  );
