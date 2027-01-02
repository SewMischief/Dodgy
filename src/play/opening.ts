/* Where a team goes off the break (Goldy, Jan 1, 2027: "losing 1 is normal, and happens about half the time in real life… but we also don't go far", and "try for a more even
   spread across the field. no more than 2 players on a side"). The field is three avenues, snake, middle, and Dorito: "you can do 2-1-2, 2-2-1, 1-2-2", and "don't always have to
   keep one at home". On a side, the first one goes to God or Dallas, and the second to the outside, at a corner, or now and then far up the field.
   In `opening`, bunkers are seen from the team's own end, with its start box at x 4, y 60, and the snake side at y over 60. */

import { across } from './start.ts';

export type Spot = { x: number; y: number };
/** One player's first run. out: to the outside, where the other team gets a long look at them. */
export type Run<T> = { at: T; out: boolean };
/** How many go down each avenue: snake, middle, and Dorito. */
export type Split = [snake: number, middle: number, dorito: number];
const SPLITS: Split[] = [[2, 1, 2], [2, 2, 1], [1, 2, 2]];

/** Feet up the field: a short first run ends before NEAR, and the longest one before FAR. */
const NEAR = 34, FAR = 58;
/** Which avenue a bunker is in: 0 snake, 1 middle, 2 Dorito. God and Dallas are on their sides, and home is always the middle. */
export const avenue = (y: number, home = false) => (home || (y > 42 && y < 74) ? 1 : y < 60 ? 2 : 0);

/** On the field itself, so a 1v1 layout's avenues shrink with it. True when two of these are already on the same side as `b`, so it would be a third one there. The middle and home never count. */
export function thirdThere(b: Spot, others: readonly Spot[], home?: Spot | null): boolean {
  const side = (q: Spot) => avenue(across(q.y), q === home), a = side(b);
  return a !== 1 && others.filter((q) => side(q) === a).length > 1;
}

/** The split for a team of five. `you`: if you're one of them, the avenue your spot on the box faces. From the middle, there's room left for you on both sides. */
export function splitOf(you: number | null, random: () => number): Split {
  if (you === 1) return [1, 2, 1];
  const s: Split = [...SPLITS[Math.floor(random() * SPLITS.length)]];
  if (you !== null) s[you]--;
  return s;
}

/** The bunkers they run to. `far`: how often a run that could go far does. Nobody shares one, except at home. */
export function opening<T extends Spot>(all: T[], home: T, split: Split, far: number, random: () => number): Run<T>[] {
  const runs: Run<T>[] = [];
  split.forEach((count, a) => {
    const here = all.filter((b) => b !== home && b.x <= FAR && avenue(b.y) === a), end = runs.length + count;
    const add = (list: T[], out: boolean) => {
      const L = list.filter((b) => !runs.some((r) => Math.hypot(r.at.x - b.x, r.at.y - b.y) < 8));
      if (L.length && runs.length < end) runs.push({ at: L[Math.floor(random() * L.length)], out });
    };
    const near = here.filter((b) => b.x < NEAR), up = here.filter((b) => b.x >= NEAR);
    if (a === 1) {
      const more = () => (random() < far ? [up, near] : [near, up]).forEach((L) => add(L, L === up));
      if (random() < 0.3) more();
      if (runs.length < end) runs.push({ at: home, out: false });
      if (random() < 0.6) more();
      while (runs.length < end) runs.push({ at: home, out: false });
      return;
    }
    const inside = [...near].sort((b, c) => b.x + Math.abs(b.y - (a ? 37 : 80)) - c.x - Math.abs(c.y - (a ? 37 : 80))).slice(0, 1);
    if (count > 1 || random() < 0.7) add(inside, false);
    const outside = (L: T[]) => L.filter((b) => !inside.includes(b));
    for (const L of random() < far ? [up, outside(near), near] : [outside(near), up, near]) add(L, true);
  });
  return runs;
}
