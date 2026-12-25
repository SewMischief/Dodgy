// Where a Play opponent bumps up to next: a free bunker closer to you, a short clear run away.
// Pure math, no Three.js, so it can be tested on its own. Field feet.

/** Shortest and longest run to the next bunker, how much closer it has to get them, and how near you they stop. */
export const BUMP_MIN = 10;
export const BUMP_MAX = 45;
export const BUMP_GAIN = 6;
export const BUMP_STOP = 25;

export interface Spot {
  cx: number;
  cy: number;
  height: number;
}

/**
 * Index of the bunker to bump to, or -1 to stay put. `taken` are bunkers a teammate is in.
 * `clear(from, to)` says whether they can run straight from one bunker to the other.
 */
export function pickBump(spots: Spot[], from: number, taken: number[], me: { x: number; y: number }, clear: (from: number, to: number) => boolean, rand: () => number = Math.random): number {
  const a = spots[from];
  const now = Math.hypot(a.cx - me.x, a.cy - me.y);
  const pool: Array<{ i: number; s: number }> = [];
  spots.forEach((o, i) => {
    if (i === from || o.height < 3.2 || taken.includes(i)) return;
    const run = Math.hypot(o.cx - a.cx, o.cy - a.cy);
    const left = Math.hypot(o.cx - me.x, o.cy - me.y);
    if (run < BUMP_MIN || run > BUMP_MAX || left < BUMP_STOP || now - left < BUMP_GAIN) return;
    pool.push({ i, s: run + rand() * 15 });
  });
  pool.sort((x, y) => x.s - y.s);
  return pool.find((c) => clear(from, c.i))?.i ?? -1;
}
