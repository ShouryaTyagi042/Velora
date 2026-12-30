import { useCallback, useEffect, useEffectEvent, useState } from 'react';

import { isAbort } from '@/api/client';

/** Every screen's data is one of these. "loading" with data means a refresh is in flight. */
export type Async<T> =
  { status: 'loading'; data?: T } | { status: 'ok'; data: T } | { status: 'error'; error: Error; data?: T };

type Keyed<T> = { key: string; value: Async<T> };

/**
 * Runs fetcher when deps change, aborts the previous run and on unmount, and exposes refetch.
 * The fetcher gets an AbortSignal; pass it to fetch so a screen that's gone stops downloading.
 * deps must be JSON-serialisable (ids, filters).
 *
 * The result is stored with the deps it was fetched for, so a change of deps reads as
 * "loading" (keeping the old data on screen) without a synchronous setState in the effect.
 */
export function useAsync<T>(fetcher: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]) {
  const [tick, setTick] = useState({ n: 0, asked: false });
  const key = JSON.stringify([deps, tick.n]);
  const [result, setResult] = useState<Keyed<T>>({ key: '', value: { status: 'loading' } });
  const run = useEffectEvent((signal: AbortSignal) => fetcher(signal));

  useEffect(() => {
    const ctrl = new AbortController();
    run(ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) setResult({ key, value: { status: 'ok', data } });
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted || isAbort(e)) return;
        const error = e instanceof Error ? e : new Error(String(e));
        setResult((prev) => ({ key, value: { status: 'error', error, data: prev.value.data } }));
      });
    return () => ctrl.abort();
  }, [key]);

  const state: Async<T> = result.key === key ? result.value : { status: 'loading', data: result.value.data };
  /** Reload quietly (the screen came back into view, a retry). */
  const refetch = useCallback(() => setTick((t) => ({ n: t.n + 1, asked: false })), []);
  /** Reload because the user asked: `refreshing` is true until it lands, so only a pull shows a spinner. */
  const refresh = useCallback(() => setTick((t) => ({ n: t.n + 1, asked: true })), []);
  return { state, refetch, refresh, refreshing: tick.asked && state.status === 'loading' };
}
