/* Where a team goes off the break (Goldy, Jan 1, 2027: "losing 1 is normal, and happens about half the time in real life… but we also don't go far").
   Like the breakouts Goldy drew: somebody at home, somebody at God, somebody at Dallas or the first Dorito, most of them shooting, and nobody, one, or two who make a big run.
   Bunkers are seen from the team's own end, with its start box at x 4, y 60, and the snake side at y over 60. */
import { isBack } from './back.ts';

export type Spot = { x: number; y: number; h: number };
/** One player's first run. big: far up the field or out to a corner, where the other team gets a long look at them. */
export type Run<T> = { at: T; big: boolean };

/** Feet up the field: a short first run ends before NEAR, and the longest one before FAR. WIDE: feet from the middle that count as out at a corner. */
const NEAR = 34, FAR = 58, WIDE = 30;

/**
 * The bunkers a team of `n` runs to, the ones that matter most first. `big` is how many make a big run on average, from 0 to 2.
 * Nobody shares one, except two at home. With fewer bunkers than players, the list is shorter.
 */
export function opening<T extends Spot>(all: T[], home: T | undefined, n: number, big: number, random: () => number): Run<T>[] {
  const out: Run<T>[] = [];
  const add = (list: T[], big = false) => {
    const L = list.filter((b) => b !== home && !out.some((o) => Math.hypot(o.at.x - b.x, o.at.y - b.y) < 8));
    if (!L.length || out.length >= n) return false;
    out.push({ at: L[Math.floor(random() * L.length)], big });
    return true;
  };
  const wide = (b: T) => Math.abs(b.y - 60) > WIDE, snake = (b: T) => b.y > 66;
  const near = all.filter((b) => b.x < NEAR), far = all.filter((b) => b.x >= NEAR && b.x <= FAR);
  const safe = near.filter((b) => !wide(b)), corners = near.filter(wide);
  const closest = (L: T[], y: number) => L.filter((b) => b.x < 21 && isBack(b.x, b.y, b.h)).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y)).slice(0, 1);
  let left = Math.min(2, Math.floor(big + random()));
  add(closest(near.filter(snake), 80));
  // Dallas, or the first Dorito, and then at most one more big run, to the snake side
  const d1 = left > 0 && random() < 0.4 && add(corners.filter((b) => !snake(b)), true);
  if (d1) left--;
  else add(closest(near.filter((b) => b.y < 54), 37));
  if (home && out.length < n) out.push({ at: home, big: false });
  // one to each side, never two down the same one
  const sides = d1 ? [true] : random() < 0.5 ? [true, false] : [false, true];
  for (const s of sides.slice(0, left)) add((random() < 0.4 ? corners : far).filter((b) => snake(b) === s), true) || add([...corners, ...far].filter((b) => snake(b) === s), true);
  // two at home, one out each side, until one of them leaves
  if (home && out.length < n && random() < 0.6) out.push({ at: home, big: false });
  while (add(safe));
  if (home && out.length < n && out.filter((o) => o.at === home).length < 2) out.push({ at: home, big: false });
  while (add(near, true));
  return out;
}
