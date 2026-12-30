import { useMemo, useState } from 'react';

import type { Actor } from '@/api/media';

const HOW_MANY = 10;

/** The ten newest, by when their first film was added. None from a server that doesn't say. */
export const newest = (everyone: Actor[]) =>
  everyone
    .filter((a) => a.addedAt)
    .sort((a, b) => Date.parse(b.addedAt!) - Date.parse(a.addedAt!))
    .slice(0, HOW_MANY);

/** A number from a name that looks random, and is the same for the same seed. */
function rank(name: string, seed: number): number {
  let h = seed;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * Ten actors at random. They stay while Home reloads behind them (coming back from a film), until
 * shuffle() picks again. `pick` changes with every shuffle.
 */
export function useSomeActors(everyone: Actor[] | undefined) {
  const [pick, setPick] = useState(newSeed);
  const some = useMemo(
    () => [...(everyone ?? [])].sort((a, b) => rank(a.name, pick) - rank(b.name, pick)).slice(0, HOW_MANY),
    [everyone, pick],
  );
  return { some, pick, shuffle: () => setPick(newSeed()) };
}
