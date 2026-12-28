import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { putProgress, type ProgressUpdate } from '@/api/media';

import { markSynced, saveLocal } from './store';

const THROTTLE_MS = 10_000;

type Observation = { positionMs: number; durationMs: number } | { page: number; pageCount: number };

/**
 * Reports where the user is. report() is cheap to call often (every timeUpdate): it saves
 * locally and sends at most every 10 s — a throttle, not a debounce, because a debounce never
 * fires during continuous playback. flush() sends now (pause, seek, leaving the screen,
 * backgrounding). At most one request is in flight; whatever arrives meanwhile is sent next.
 */
export function useProgressSync(mediaId: string) {
  const latest = useRef<ProgressUpdate | null>(null);
  const sentTs = useRef<string | null>(null);
  const inFlight = useRef(false);
  const lastSend = useRef(0);

  const send = useCallback(async () => {
    if (inFlight.current) return; // the running loop picks up whatever is latest
    inFlight.current = true;
    try {
      // Keep sending while something newer than the last acknowledged update is waiting.
      for (;;) {
        const update = latest.current;
        if (!update || update.clientTs === sentTs.current) break;
        lastSend.current = Date.now();
        try {
          await putProgress(mediaId, update);
          sentTs.current = update.clientTs;
          await markSynced(mediaId, update.clientTs);
        } catch {
          break; // stays unsynced locally; the next flush or launch retries
        }
        if (Date.now() - lastSend.current < THROTTLE_MS && latest.current?.clientTs !== sentTs.current) {
          break; // newer data arrived quickly: the throttle (or a flush) will send it
        }
      }
    } finally {
      inFlight.current = false;
    }
  }, [mediaId]);

  const report = useCallback(
    (obs: Observation) => {
      const update = { ...obs, clientTs: new Date().toISOString() } as ProgressUpdate;
      latest.current = update;
      void saveLocal(mediaId, update);
      if (Date.now() - lastSend.current >= THROTTLE_MS) void send();
    },
    [mediaId, send],
  );

  const flush = useCallback(() => {
    if (latest.current) void saveLocal(mediaId, latest.current, { flush: true });
    void send();
  }, [mediaId, send]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, [flush]);

  useFocusEffect(useCallback(() => () => flush(), [flush]));

  return { report, flush };
}
