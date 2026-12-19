/**
 * Goldy's pick Exp-E (Dec 18): when a menu tile opens more controls (Shot, Weather, Opps), that tile grows into a box
 * holding them. The tile is the one whose key matches the open controls' name.
 */
export function growOwner<T extends { key: string }>(s: { items: T[]; extraName?: string }): T | undefined {
  const k = s.extraName?.toLowerCase();
  return k ? s.items.find((i) => i.key === k) : undefined;
}

/**
 * Goldy's pick Exp-P (Dec 18): the Draw section's "+" tiles join their Show tiles, so each layer is one row with a
 * small + at the end. The Draw section is the one holding only add-* tiles; "add-zone" belongs to "zones".
 * Returns, for each Show tile, its + tile (by the tile itself: two tiles can share a key, like the Bounce layer and
 * the lane extra "Bounces <100"), and the Draw section's index (or -1 while drawing, when it holds Done).
 */
export function mergeAdds<T extends { key: string }>(sections: { items: T[] }[]): { drawAt: number; adds: Map<T, T>; leftover: T[] } {
  const drawAt = sections.findIndex((s) => s.items.length > 0 && s.items.every((i) => i.key.startsWith('add-')));
  const adds = new Map<T, T>();
  if (drawAt < 0) return { drawAt, adds, leftover: [] };
  const pool = [...sections[drawAt].items];
  sections.forEach((s, n) => {
    if (n === drawAt) return;
    for (const it of s.items) {
      const k = pool.findIndex((a) => a.key === 'add-' + it.key || a.key + 's' === 'add-' + it.key);
      if (k >= 0) adds.set(it, pool.splice(k, 1)[0]);
    }
  });
  return { drawAt, adds, leftover: pool };
}
