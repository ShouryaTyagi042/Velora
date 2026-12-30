import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { MediaSort } from '@/api/media';
import { readJSON, writeJSON } from '@/storage';

export type ReadingDirection = 'horizontal' | 'vertical';
/** grid: two to a row on a phone. large: one. list: titles beside a small picture. */
export type LibraryLayout = 'grid' | 'large' | 'list';
export type ActorLayout = Exclude<LibraryLayout, 'grid'>;

type Settings = {
  readingDirection: ReadingDirection;
  setReadingDirection: (d: ReadingDirection) => void;
  previewsEnabled: boolean;
  setPreviewsEnabled: (on: boolean) => void;
  /** Videos, and the films on an actor's page. */
  librarySort: MediaSort;
  setLibrarySort: (s: MediaSort) => void;
  comicSort: MediaSort;
  setComicSort: (s: MediaSort) => void;
  /** Videos, and the films on an actor's page. */
  videoLayout: LibraryLayout;
  setVideoLayout: (l: LibraryLayout) => void;
  comicLayout: LibraryLayout;
  setComicLayout: (l: LibraryLayout) => void;
  /** Everyone in the library. */
  actorLayout: ActorLayout;
  setActorLayout: (l: ActorLayout) => void;
};

const SettingsContext = createContext<Settings | null>(null);

const KEY = 'velora.settings.v1';
type Stored = {
  readingDirection?: ReadingDirection;
  previewsEnabled?: boolean;
  librarySort?: MediaSort;
  comicSort?: MediaSort;
  videoLayout?: LibraryLayout;
  comicLayout?: LibraryLayout;
  actorLayout?: LibraryLayout;
};

/** App-wide preferences, persisted on the device. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<Required<Stored>>({
    readingDirection: 'horizontal',
    previewsEnabled: true,
    librarySort: 'recent',
    comicSort: 'recent',
    videoLayout: 'grid',
    comicLayout: 'grid',
    actorLayout: 'large',
  });

  useEffect(() => {
    void readJSON<Stored>(KEY).then((s) => {
      if (s) setStored((cur) => ({ ...cur, ...s }));
    });
  }, []);

  const value = useMemo(() => {
    const save = (patch: Stored) =>
      setStored((cur) => {
        const next = { ...cur, ...patch };
        void writeJSON(KEY, next);
        return next;
      });
    return {
      readingDirection: stored.readingDirection,
      setReadingDirection: (d: ReadingDirection) => save({ readingDirection: d }),
      previewsEnabled: stored.previewsEnabled,
      setPreviewsEnabled: (on: boolean) => save({ previewsEnabled: on }),
      librarySort: stored.librarySort,
      setLibrarySort: (s: MediaSort) => save({ librarySort: s }),
      comicSort: stored.comicSort,
      setComicSort: (s: MediaSort) => save({ comicSort: s }),
      videoLayout: stored.videoLayout,
      setVideoLayout: (l: LibraryLayout) => save({ videoLayout: l }),
      comicLayout: stored.comicLayout,
      setComicLayout: (l: LibraryLayout) => save({ comicLayout: l }),
      actorLayout: stored.actorLayout === 'list' ? ('list' as const) : ('large' as const), // 'grid' was offered once
      setActorLayout: (l: ActorLayout) => save({ actorLayout: l }),
    };
  }, [stored]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Settings {
  const s = useContext(SettingsContext);
  if (!s) throw new Error('useSettings outside SettingsProvider');
  return s;
}
