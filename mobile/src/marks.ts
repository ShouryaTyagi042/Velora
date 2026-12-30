import { useSyncExternalStore } from 'react';

import { setSaved, type Mark } from '@/api/media';

/**
 * What this session put on Favourites and Watch later or took off, over what the server said when a
 * screen loaded: every button and list changes at once, on every open screen.
 */
type Marks = ReadonlyMap<string, Partial<Record<Mark, boolean>>>;

const none: Marks = new Map();
let state = none;
const listeners = new Set<() => void>();

function put(id: string, mark: Mark, on: boolean | undefined) {
  state = new Map(state).set(id, { ...state.get(id), [mark]: on });
  listeners.forEach((l) => l());
}

/** Shows at once; if the server can't be told, goes back to how it was and throws. */
export async function setMark(id: string, mark: Mark, on: boolean) {
  const before = state.get(id)?.[mark];
  put(id, mark, on);
  try {
    await setSaved(id, mark, on);
  } catch (e) {
    put(id, mark, before);
    throw e;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useMarks = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => none,
  );
