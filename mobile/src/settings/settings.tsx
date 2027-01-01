import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { MediaSort, SortOrder } from '@/api/media';
import { readJSON, writeJSON } from '@/storage';

export type ReadingDirection = 'horizontal' | 'vertical';
/** grid: two to a row on a phone. large: one. list: titles beside a small picture. */
export type LibraryLayout = 'grid' | 'large' | 'list';
/** Which shorts the feed mixes: all of them, or one kind. */
export type ShortsKind = 'all' | 'video' | 'anime' | 'comic';

type Settings = {
  readingDirection: ReadingDirection;
  setReadingDirection: (d: ReadingDirection) => void;
  previewsEnabled: boolean;
  setPreviewsEnabled: (on: boolean) => void;
  /** Videos, and the films on an actor's page. */
  librarySort: MediaSort;
  /** Unset: the sort's own way. */
  librarySortOrder?: SortOrder;
  setLibrarySort: (s: MediaSort, order?: SortOrder) => void;
  comicSort: MediaSort;
  comicSortOrder?: SortOrder;
  setComicSort: (s: MediaSort, order?: SortOrder) => void;
  /** Videos, and the films on an actor's page. */
  videoLayout: LibraryLayout;
  setVideoLayout: (l: LibraryLayout) => void;
  comicLayout: LibraryLayout;
  setComicLayout: (l: LibraryLayout) => void;
  shortsKind: ShortsKind;
  setShortsKind: (k: ShortsKind) => void;
  /** Comic shorts open on the comic's cover, before the pages picked from inside it. */
  shortsCovers: boolean;
  setShortsCovers: (on: boolean) => void;
  /** The films on Home, across the top and on its big cards, play with their sound. */
  heroSound: boolean;
  setHeroSound: (on: boolean) => void;
  /** A card's clips play with their sound: one card at a time. */
  cardSound: boolean;
  setCardSound: (on: boolean) => void;
};

const SettingsContext = createContext<Settings | null>(null);

const KEY = 'velora.settings.v1';
type Stored = {
  readingDirection?: ReadingDirection;
  previewsEnabled?: boolean;
  librarySort?: MediaSort;
  librarySortOrder?: SortOrder;
  comicSort?: MediaSort;
  comicSortOrder?: SortOrder;
  videoLayout?: LibraryLayout;
  comicLayout?: LibraryLayout;
  shortsKind?: ShortsKind;
  shortsCovers?: boolean;
  heroSound?: boolean;
  cardSound?: boolean;
};

/** App-wide preferences, persisted on the device. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<Omit<Required<Stored>, 'librarySortOrder' | 'comicSortOrder'> & Stored>({
    readingDirection: 'horizontal',
    previewsEnabled: true,
    librarySort: 'recent',
    comicSort: 'recent',
    videoLayout: 'grid',
    comicLayout: 'grid',
    shortsKind: 'all',
    shortsCovers: false,
    heroSound: false,
    cardSound: false,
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
      librarySortOrder: stored.librarySortOrder,
      setLibrarySort: (s: MediaSort, order?: SortOrder) => save({ librarySort: s, librarySortOrder: order }),
      comicSort: stored.comicSort,
      comicSortOrder: stored.comicSortOrder,
      setComicSort: (s: MediaSort, order?: SortOrder) => save({ comicSort: s, comicSortOrder: order }),
      videoLayout: stored.videoLayout,
      setVideoLayout: (l: LibraryLayout) => save({ videoLayout: l }),
      comicLayout: stored.comicLayout,
      setComicLayout: (l: LibraryLayout) => save({ comicLayout: l }),
      shortsKind: stored.shortsKind,
      setShortsKind: (k: ShortsKind) => save({ shortsKind: k }),
      shortsCovers: stored.shortsCovers,
      setShortsCovers: (on: boolean) => save({ shortsCovers: on }),
      heroSound: stored.heroSound,
      setHeroSound: (on: boolean) => save({ heroSound: on }),
      cardSound: stored.cardSound,
      setCardSound: (on: boolean) => save({ cardSound: on }),
    };
  }, [stored]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Settings {
  const s = useContext(SettingsContext);
  if (!s) throw new Error('useSettings outside SettingsProvider');
  return s;
}
