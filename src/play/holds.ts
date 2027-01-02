// Where a team sets up to defend: which spots, held together, make it hardest to reach the buzzer (Goldy, Jan 1, 2027: "max protection of player and
// buzzer (overall), and widest/easiest to shoot gaps that the player must cross through to access the buzzer").
//
// The field is split into 5 ft squares. Every spot knows which squares it can shoot, worked out once per layout. Someone running at the buzzer pays for every foot,
// and more for every foot that somebody can shoot. What a team's spots are worth is what the cheapest ways in still cost, so a spot only counts if it holds a
// gap they need.

export const CELL = 5, W = 30, H = 24, N = W * H;
/** What a foot in the open costs, next to a foot nobody can shoot. */
const OPEN = 1, FREE = 0.25;
/** What each bunker that can shoot a spot takes off it. */
const RISK = 2.2;

export const cellAt = (x: number, y: number) =>
  Math.max(0, Math.min(H - 1, Math.floor(y / CELL))) * W + Math.max(0, Math.min(W - 1, Math.floor(x / CELL)));
export const middle = (c: number): [number, number] => [((c % W) + 0.5) * CELL, (Math.floor(c / W) + 0.5) * CELL];

/** How good a shot is at a runner this far away: sure up to 30 ft, and down to about a third at 110. */
export const shotAt = (d: number) => Math.max(0.3, Math.min(1, 1.25 - d / 120));

export interface Held {
  /** For each square, 0 to 1: how well it's shot from here. */
  sees: Float32Array;
  /** How many of the other team's bunkers can shoot this spot. */
  risk: number;
}

/** How much of each square's ground is open, from several spots together. Two on the same gap are only a little better than one. */
export function together(held: readonly Held[], out = new Float32Array(N)): Float32Array {
  out.fill(1);
  for (const h of held) for (let i = 0; i < N; i++) out[i] *= 1 - 0.8 * h.sees[i];
  for (let i = 0; i < N; i++) out[i] = 1 - out[i];
  return out;
}

const key = new Float32Array(N * 9), item = new Int32Array(N * 9);
/** What it costs to reach the buzzer from every square, and the next square on the cheapest way there. `block` is 1 where nobody can walk. */
export function waysIn(goal: number, block: Uint8Array, shot: ArrayLike<number>, next?: Int32Array): Float32Array {
  const cost = new Float32Array(N).fill(1e9);
  let n = 0;
  const push = (k: number, v: number) => {
    let i = n++;
    for (; i > 0; ) {
      const p = (i - 1) >> 1;
      if (key[p] <= k) break;
      key[i] = key[p];
      item[i] = item[p];
      i = p;
    }
    key[i] = k;
    item[i] = v;
  };
  cost[goal] = 0;
  push(0, goal);
  while (n) {
    const k = key[0], c = item[0], lk = key[--n], lv = item[n];
    for (let i = 0; ; ) {
      let j = 2 * i + 1;
      if (j >= n) {
        key[i] = lk;
        item[i] = lv;
        break;
      }
      if (j + 1 < n && key[j + 1] < key[j]) j++;
      if (key[j] >= lk) {
        key[i] = lk;
        item[i] = lv;
        break;
      }
      key[i] = key[j];
      item[i] = item[j];
      i = j;
    }
    if (k > cost[c]) continue;
    const x = c % W, y = (c / W) | 0;
    for (let dy = -1; dy < 2; dy++)
      for (let dx = -1; dx < 2; dx++) {
        const X = x + dx, Y = y + dy, e = Y * W + X;
        if ((!dx && !dy) || X < 0 || Y < 0 || X >= W || Y >= H || block[e]) continue;
        if (dx && dy && (block[y * W + X] || block[Y * W + x])) continue;
        const to = k + (dx && dy ? 1.414 : 1) * CELL * (FREE + OPEN * 0.5 * (shot[c] + shot[e]));
        if (to < cost[e]) {
          cost[e] = to;
          if (next) next[e] = c;
          push(to, e);
        }
      }
  }
  return cost;
}

/** How hard a set of spots makes it to come in from `from` squares: the easiest way in counts as much as all the others put together. */
export function worth(cost: Float32Array, from: readonly number[], held: readonly Held[]): number {
  let least = 1e9, sum = 0, n = 0;
  for (const c of from) {
    if (cost[c] > 1e8) continue;
    least = Math.min(least, cost[c]);
    sum += cost[c];
    n++;
  }
  return n ? least + sum / n - RISK * held.reduce((a, h) => a + h.risk, 0) : -1e9;
}

/** The cheapest way in from a square, as squares, the buzzer last. */
export function wayFrom(c: number, goal: number, next: Int32Array): number[] {
  const out: number[] = [];
  for (let i = 0; c >= 0 && c !== goal && i < N; i++) out.push((c = next[c]));
  return out;
}

/** Small, and always the same for the same numbers, so a team doesn't set up alike every point, and a check can repeat one. */
const dice = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Picks `n` spots to hold together. It stops after each try, so the work can be spread over many pictures. `seed` changes the setup a little from point to point.
 * `crowds`: a spot that can't be held along with these others. */
export function* setUp<S extends Held & { x: number; y: number; b: object }>(
  spots: readonly S[], n: number, seed: number, goal: number, block: Uint8Array, from: readonly number[],
  crowds: (s: S, others: readonly S[]) => boolean = () => false,
): Generator<void, S[]> {
  const shot = new Float32Array(N), liked = spots.map((_, i) => dice(i + 1, seed) * 16);
  const fits = (s: S, L: readonly S[]) => !crowds(s, L) && !L.some((q) => q.b === s.b || Math.hypot(q.x - s.x, q.y - s.y) < 7);
  const value = (L: readonly S[]) => worth(waysIn(goal, block, together(L, shot)), from, L) + L.reduce((a, s) => a + liked[spots.indexOf(s)], 0);
  let set: S[] = [], now = -1e9;
  while (set.length < n) {
    let best: S | null = null;
    now = -1e9;
    for (const s of spots) {
      if (!fits(s, set)) continue;
      const v = value([...set, s]);
      if (v > now) [now, best] = [v, s];
      yield;
    }
    if (!best) break;
    set = [...set, best];
  }
  // then each of them looks for a better spot once, now that the others are in place
  for (let i = 0; i < set.length; i++) {
    const rest = set.filter((_, j) => j !== i);
    for (const s of spots) {
      if (set.includes(s) || !fits(s, rest)) continue;
      const v = value([...rest, s]);
      if (v > now + 0.5) {
        now = v;
        set = [...rest.slice(0, i), s, ...rest.slice(i)];
      }
      yield;
    }
  }
  return set;
}
