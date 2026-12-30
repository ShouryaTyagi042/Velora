import type { Actor } from '@/api/media';

/** The letter a name is found under: É is under E, and anything outside A to Z under #. */
export function letterOf(name: string): string {
  const first = name.trim().normalize('NFD').charAt(0).toUpperCase();
  return first >= 'A' && first <= 'Z' ? first : '#';
}

/** By name, each letter's people together and # last. */
export function byLetter(actors: Actor[]): Actor[] {
  const key = (a: Actor) => letterOf(a.name).replace('#', 'ZZ');
  return [...actors].sort((a, b) => key(a).localeCompare(key(b), 'en') || a.name.localeCompare(b.name));
}
