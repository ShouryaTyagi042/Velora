/**
 * Which pages of a comic to show in a loop, picked as a film's clips are: three runs of consecutive
 * pages from the start, the middle and the end, the middle run twice as long as each of the others.
 * The start run opens after the cover, the end run stops at 90% (before the back matter), and the
 * middle run is centred at `middle` of the way through. A comic of `n` pages or fewer is shown whole.
 * The server picks Shorts' pages the same way (shorts.ComicPages), with the middle moved by the seed.
 */
export function comicPages(pageCount: number, n: number, middle = 0.5): number[] {
  if (pageCount <= 0) return [];
  if (pageCount <= n) return run(1, pageCount);
  const s = Math.floor(n / 4);
  const e = s;
  const m = n - s - e;
  const endLast = clamp(Math.round(pageCount * 0.9), s + 1 + m + e, pageCount);
  const midFirst = clamp(Math.floor(pageCount * middle) - Math.floor(m / 2), s + 2, endLast - e - m + 1);
  return [...run(2, s), ...run(midFirst, m), ...run(endLast - e + 1, e)];
}

const run = (first: number, n: number) => Array.from({ length: n }, (_, i) => first + i);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
