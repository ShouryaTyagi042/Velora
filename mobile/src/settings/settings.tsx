import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

export type ReadingDirection = 'horizontal' | 'vertical';

type Settings = {
  readingDirection: ReadingDirection;
  setReadingDirection: (d: ReadingDirection) => void;
};

const SettingsContext = createContext<Settings | null>(null);

/** App-wide preferences. In memory for now; M10 persists them with progress. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [readingDirection, setReadingDirection] = useState<ReadingDirection>('horizontal');
  const value = useMemo(() => ({ readingDirection, setReadingDirection }), [readingDirection]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Settings {
  const s = useContext(SettingsContext);
  if (!s) throw new Error('useSettings outside SettingsProvider');
  return s;
}
