import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { readJSON, writeJSON } from '@/storage';

export type ReadingDirection = 'horizontal' | 'vertical';

type Settings = {
  readingDirection: ReadingDirection;
  setReadingDirection: (d: ReadingDirection) => void;
};

const SettingsContext = createContext<Settings | null>(null);

const KEY = 'velora.settings.v1';
type Stored = { readingDirection?: ReadingDirection };

/** App-wide preferences, persisted on the device. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [readingDirection, setDirection] = useState<ReadingDirection>('horizontal');

  useEffect(() => {
    void readJSON<Stored>(KEY).then((s) => {
      if (s?.readingDirection) setDirection(s.readingDirection);
    });
  }, []);

  const value = useMemo(
    () => ({
      readingDirection,
      setReadingDirection: (d: ReadingDirection) => {
        setDirection(d);
        void writeJSON(KEY, { readingDirection: d } satisfies Stored);
      },
    }),
    [readingDirection],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Settings {
  const s = useContext(SettingsContext);
  if (!s) throw new Error('useSettings outside SettingsProvider');
  return s;
}
