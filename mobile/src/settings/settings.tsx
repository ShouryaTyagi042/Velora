import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { readJSON, writeJSON } from '@/storage';

export type ReadingDirection = 'horizontal' | 'vertical';

type Settings = {
  readingDirection: ReadingDirection;
  setReadingDirection: (d: ReadingDirection) => void;
  previewsEnabled: boolean;
  setPreviewsEnabled: (on: boolean) => void;
};

const SettingsContext = createContext<Settings | null>(null);

const KEY = 'velora.settings.v1';
type Stored = { readingDirection?: ReadingDirection; previewsEnabled?: boolean };

/** App-wide preferences, persisted on the device. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<Required<Stored>>({ readingDirection: 'horizontal', previewsEnabled: true });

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
    };
  }, [stored]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Settings {
  const s = useContext(SettingsContext);
  if (!s) throw new Error('useSettings outside SettingsProvider');
  return s;
}
