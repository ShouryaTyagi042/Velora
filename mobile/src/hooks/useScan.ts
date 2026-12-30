import { useCallback, useEffect, useRef, useState } from 'react';

import { getJob, startScan, type Job } from '@/api/jobs';

const POLL_MS = 1000;

/**
 * Starts a library scan on the server and polls its job until it finishes, then calls onDone.
 * The scan runs in the background on the server (202 + job id); polling once a second is plenty
 * for a progress line and costs one tiny request.
 */
export function useScan(onDone: () => void) {
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [finished, setFinished] = useState(false);
  const alive = useRef(true);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const scan = useCallback(async () => {
    setError(null);
    setFinished(false);
    try {
      const { jobId } = await startScan();
      for (;;) {
        const j = await getJob(jobId);
        if (!alive.current) return;
        setJob(j);
        if (j.status === 'failed') throw new Error(j.error ?? 'The scan failed on the server');
        if (j.status !== 'running') break;
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
      setFinished(true);
      onDoneRef.current();
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      if (alive.current) setJob(null);
    }
  }, []);

  return { scan, scanning: job !== null, job, error, finished };
}
