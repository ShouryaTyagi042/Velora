import { putProgress, type Media, type ProgressUpdate } from '@/api/media';

import { getLocal, markSynced, newest, saveLocal } from './store';

export type Resume = {
  /** Where to pick up; undefined when not started, only just started, or finished. */
  positionMs?: number;
  page?: number;
  finished: boolean;
};

type Point = { positionMs?: number; durationMs?: number; page?: number; pageCount?: number };

/** The server's rule (server/internal/progress): the credits count as the end. */
function isFinished(p: Point): boolean {
  if (p.durationMs) {
    const tail = Math.min(Math.max(p.durationMs / 20, 30_000), 300_000);
    return (p.positionMs ?? 0) >= p.durationMs - tail;
  }
  return !!p.pageCount && (p.page ?? 0) >= p.pageCount;
}

/** Where the user is in this item: the newer of the server's row and this device's copy. */
export async function resumePoint(m: Media): Promise<Resume> {
  const p = newest<Point & { clientTs?: string; updatedAt?: string }>(m.progress, await getLocal(m.id));
  if (!p) return { finished: false };
  if (isFinished(p)) return { finished: true };
  return {
    positionMs: (p.positionMs ?? 0) > 5000 ? p.positionMs : undefined,
    page: (p.page ?? 0) > 1 ? p.page : undefined,
    finished: false,
  };
}

/** Takes an item out of Continue Watching / Reading by recording it as finished. */
export async function markFinished(m: Media): Promise<void> {
  const clientTs = new Date().toISOString();
  const durationMs = m.video?.durationMs;
  const pageCount = m.comic?.pageCount;
  let update: ProgressUpdate;
  if (durationMs) update = { positionMs: durationMs, durationMs, clientTs };
  else if (pageCount) update = { page: pageCount, pageCount, clientTs };
  else return;
  await putProgress(m.id, update);
  await saveLocal(m.id, update, { flush: true });
  await markSynced(m.id, clientTs);
}
