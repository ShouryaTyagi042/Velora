import { putProgress, type ProgressUpdate } from '@/api/media';
import { readJSON, writeJSON } from '@/storage';

/**
 * Local-first progress. Every observation is written here before it is sent, so killing the
 * app loses at most the last couple of seconds; unsynced entries are pushed on next launch.
 * The server's timestamp guard makes resending old entries harmless.
 */
export type LocalEntry = ProgressUpdate & { synced: boolean };

const KEY = 'velora.progress.v1';
let cache: Record<string, LocalEntry> | undefined;
let loading: Promise<Record<string, LocalEntry>> | undefined;

async function all(): Promise<Record<string, LocalEntry>> {
  if (cache) return cache;
  loading ??= readJSON<Record<string, LocalEntry>>(KEY).then((v) => (cache = v ?? {}));
  return loading;
}

let writeTimer: ReturnType<typeof setTimeout> | undefined;
function persist(now = false) {
  if (writeTimer) clearTimeout(writeTimer);
  const doWrite = () => {
    writeTimer = undefined;
    void writeJSON(KEY, cache);
  };
  if (now) doWrite();
  else writeTimer = setTimeout(doWrite, 2000); // at most one disk write per 2 s while playing
}

export async function getLocal(mediaId: string): Promise<LocalEntry | undefined> {
  return (await all())[mediaId];
}

export async function saveLocal(mediaId: string, update: ProgressUpdate, opts: { flush?: boolean } = {}) {
  const map = await all();
  map[mediaId] = { ...update, synced: false };
  persist(opts.flush);
}

export async function markSynced(mediaId: string, clientTs: string) {
  const map = await all();
  const e = map[mediaId];
  if (e && e.clientTs === clientTs) {
    e.synced = true;
    persist();
  }
}

/** Pushes every unsynced entry. Called at launch; safe to call any time. */
export async function reconcile(): Promise<number> {
  const map = await all();
  let pushed = 0;
  for (const [id, e] of Object.entries(map)) {
    if (e.synced) continue;
    const { synced: _synced, ...update } = e;
    try {
      await putProgress(id, update);
      await markSynced(id, e.clientTs);
      pushed++;
    } catch {
      // offline or the item is gone: try again next launch
    }
  }
  persist(true);
  return pushed;
}

/** The resume point: whichever of local and server is newer. */
export function newest<T extends { clientTs?: string; updatedAt?: string }>(a?: T, b?: T): T | undefined {
  if (!a) return b;
  if (!b) return a;
  const ta = Date.parse(a.clientTs ?? a.updatedAt ?? '');
  const tb = Date.parse(b.clientTs ?? b.updatedAt ?? '');
  return ta >= tb ? a : b;
}
