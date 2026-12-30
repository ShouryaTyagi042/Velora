/** For comparing names: no case, no accents. */
export const fold = (s: string) => s.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The items whose name has `q` in it, those with a word starting with it first. All of them for no `q`. */
export function matching<T extends { name: string }>(items: T[], q: string): T[] {
  const want = fold(q);
  if (!want) return items;
  const rank = (i: T) => {
    const name = fold(i.name);
    if (name.startsWith(want)) return 0;
    if (name.includes(` ${want}`)) return 1;
    return name.includes(want) ? 2 : 3;
  };
  return items
    .map((item) => ({ item, at: rank(item) }))
    .filter((x) => x.at < 3)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.item);
}
