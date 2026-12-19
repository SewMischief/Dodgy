/**
 * Goldy's pick Exp-E (Dec 18): when a menu tile opens more controls (Shot, Weather, Opps), that tile grows into a box
 * holding them. The tile is the one whose key matches the open controls' name.
 */
export function growOwner<T extends { key: string }>(s: { items: T[]; extraName?: string }): T | undefined {
  const k = s.extraName?.toLowerCase();
  return k ? s.items.find((i) => i.key === k) : undefined;
}
