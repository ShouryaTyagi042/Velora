import type { Actor } from '@/api/media';

/** The letter a name is found under: É is under E, and anything outside A to Z under #. */
export function letterOf(name: string): string {
  const first = name.trim().normalize('NFD').charAt(0).toUpperCase();
  return first >= 'A' && first <= 'Z' ? first : '#';
}

const names = new Intl.Collator('en');

/**
 * By name, each letter's people together and # last. Each name's letter is worked out once, not at
 * every comparison: with hundreds of actors a sort makes thousands of them.
 */
export function byLetter(actors: Actor[]): Actor[] {
  return actors
    .map((a) => ({ a, key: letterOf(a.name).replace('#', 'ZZ') }))
    .sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : names.compare(x.a.name, y.a.name)))
    .map((x) => x.a);
}

/** Where each letter's people start in a list in letter order. */
export function letterStarts(actors: Actor[]): Map<string, number> {
  const starts = new Map<string, number>();
  actors.forEach((a, i) => {
    const l = letterOf(a.name);
    if (!starts.has(l)) starts.set(l, i);
  });
  return starts;
}
