// What the opps learn from how you play (Goldy, Jan 1, 2027: "can it learn from my play? or from losing to me?" and "if I just run down the snake side over and
// over, they put multiple guns on the snake side off the break"). After each point of a match it writes down where you ran, which bunkers you used, which side you
// leaned out of them, and what the opps tried. The next points are played with that in mind. It only knows your habits, never where you are, and it changes nobody's aim.
// It's kept on the device, by layout. New points count more than old ones, and a point you won counts more than one you lost. Places are field feet.

/** One point, as you played it. */
export interface Played {
  /** x, y, x, y: from the start box to the first bunker you stopped at, and everywhere you ran after that. */
  run: number[];
  on: number[];
  /** The bunkers you used: x, y, seconds there, and seconds leaned out toward the far tape (+) or the near one (-). */
  at: [number, number, number, number][];
  /** 1 if your team won it, and 0 if not. */
  won: number;
  /** The drawn breakout the opps ran, and where each of them stopped first. */
  by?: string;
  opps: number[];
}
export interface Spot { x: number; y: number; /** 0 to 1: how sure they are you'll be there. */ s: number }
export interface Habit {
  /** How many points it's from. */
  n: number;
  /** Where you cross off the break, and where you move later on. The surest come first. */
  cross: Spot[];
  later: Spot[];
  /** Your bunkers, and which side you lean out of them, -1 to 1. */
  spots: (Spot & { lean: number })[];
  /** How many of their players watch your usual run off the break, in 5v5. */
  guns: number;
  /** How well a drawn breakout has held up against you: under 0 has lost. 0 is not known. */
  plan: (id: string) => number;
  /** The same for a bunker one of them stops at first. */
  first: (x: number, y: number) => number;
}

/** The most points kept for a layout, and the most layouts. */
export const KEEP = 16, LAYOUTS = 20;
const FADE = 0.82, WON = 1.5, NEAR = 7, APART = 3;
const KEY = 'dodgy:fps:habits';
const sq = (x: number, y: number) => x * x + y * y;
const close = (L: number[], x: number, y: number, r = NEAR) => {
  for (let i = 0; i < L.length; i += 2) if (sq(L[i] - x, L[i + 1] - y) < r * r) return true;
  return false;
};

/** Writes down one point while it's played. */
export class Watch {
  private run: number[] = [];
  private on: number[] = [];
  private at = new Map<string, [number, number, number, number]>();
  private still = 0;
  private broke = false;
  /** Once a tick or so, for whoever you are right now. `b` is the bunker they're at, and `lean` how far out they are, across the field. */
  see(dt: number, x: number, y: number, b: { x: number; y: number } | null, settled: boolean, lean: number) {
    if (b && settled) {
      if ((this.still += dt) > 0.6) this.broke = true;
      const k = Math.round(b.x) + ',' + Math.round(b.y);
      const a = this.at.get(k) ?? [Math.round(b.x), Math.round(b.y), 0, 0];
      a[2] += dt;
      if (Math.abs(lean) > 0.5) a[3] += Math.sign(lean) * dt;
      this.at.set(k, a);
      return;
    }
    this.still = 0;
    const L = this.broke ? this.on : this.run, k = L.length;
    if (k < 120 && (!k || sq(x - L[k - 2], y - L[k - 1]) >= 16)) L.push(Math.round(x), Math.round(y));
  }
  /** Hit, and carrying on as a teammate: that isn't your break anymore. */
  swap() {
    this.broke = true;
    this.still = 0;
  }
  end(won: number, opps: number[], by?: string): Played {
    const r = (v: number) => Math.round(v * 10) / 10;
    return { run: this.run, on: this.on, at: [...this.at.values()].filter((a) => a[2] >= 1).map(([x, y, t, l]) => [x, y, r(t), r(l)]), won, opps, ...(by && { by }) };
  }
}

/** What's known from these points, the newest last. `sharp`, 0 to 1, is how well a level picks it up, and `box` is where you start. Nothing until there's something to go on. */
export function learn(points: readonly Played[], sharp = 1, box: readonly [number, number] = [4, 60]): Habit | null {
  const n = points.length;
  if (!n || !(sharp > 0)) return null;
  const age = points.map((_, i) => FADE ** (n - 1 - i)), w = points.map((p, i) => age[i] * (p.won ? WON : 1));
  const all = w.reduce((a, b) => a + b, 0), sure = sharp * (1 - 0.63 ** n);
  const share = (is: (p: Played) => boolean) => (points.reduce((a, p, i) => a + (is(p) ? w[i] : 0), 0) / all) * sure;
  // places you ran through, the ones you use the most first. Close together, because the gap you're open in can be a few feet wide
  const busy = (of: (p: Played) => number[], ok: (x: number, y: number) => boolean) => {
    const L: Spot[] = [], out: Spot[] = [];
    for (const p of points) {
      const r = of(p);
      for (let i = 0; i < r.length; i += 2) if (ok(r[i], r[i + 1])) L.push({ x: r[i], y: r[i + 1], s: share((q) => close(of(q), r[i], r[i + 1])) });
    }
    for (const q of L.sort((a, b) => b.s - a.s)) if (out.length < 24 && q.s > 0.15 && !out.some((o) => sq(o.x - q.x, o.y - q.y) < APART * APART)) out.push(q);
    return out;
  };
  // every run starts at the same box, so what's right by it says nothing, and you're past it before any paint gets there
  const cross = busy((p) => p.run, (x, y) => sq(x - box[0], y - box[1]) > (Math.abs(y - box[1]) > 8 ? 14 * 14 : 24 * 24));
  const seen = new Map<string, Spot & { lean: number }>();
  for (const p of points)
    for (const [x, y] of p.at) {
      const k = x + ',' + y;
      if (seen.has(k)) continue;
      let out = 0, lean = 0;
      points.forEach((q, i) => q.at.forEach((a) => {
        if (a[0] !== x || a[1] !== y) return;
        out += Math.abs(a[3]) * w[i];
        lean += a[3] * w[i];
      }));
      seen.set(k, { x, y, s: share((q) => q.at.some((a) => a[0] === x && a[1] === y)), lean: out ? lean / out : 0 });
    }
  const top = cross[0]?.s ?? 0;
  // plus and minus what happened when they did it, and nearly nothing from a single point
  const held = (did: (p: Played) => boolean) => {
    let sum = 0, k = 1;
    points.forEach((p, i) => {
      if (!did(p)) return;
      sum += p.won ? -age[i] : age[i];
      k += age[i];
    });
    return (sum / k) * sharp;
  };
  return {
    n,
    cross,
    later: busy((p) => p.on, () => true),
    spots: [...seen.values()].sort((a, b) => b.s - a.s).slice(0, 4),
    guns: top >= 0.82 ? 3 : top >= 0.58 ? 2 : top >= 0.42 ? 1 : 0,
    plan: (id) => held((p) => p.by === id),
    first: (x, y) => held((p) => close(p.opps, x, y, 5)),
  };
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type All = [string, Played[]][];
const nums = (v: unknown): v is number[] => Array.isArray(v) && v.every((n) => Number.isFinite(n));
const fine = (p: Played | null) => !!p && nums(p.run) && nums(p.on) && nums(p.opps) && Array.isArray(p.at) && p.at.every((a) => nums(a) && a.length === 4);

/** Everything kept, by layout, with the one played last at the end. */
function load(store: Store): All {
  try {
    const all: unknown = JSON.parse(store.getItem(KEY) ?? '[]');
    return Array.isArray(all) ? all.filter((l) => Array.isArray(l) && typeof l[0] === 'string' && Array.isArray(l[1])).map(([k, L]) => [k, L.filter(fine)]) : [];
  } catch {
    return [];
  }
}
export const habitsOn = (layout: string, store: Store = localStorage): Played[] => load(store).find(([k]) => k === layout)?.[1] ?? [];
export function remember(layout: string, p: Played, store: Store = localStorage) {
  const all = load(store), L = all.find(([k]) => k === layout)?.[1] ?? [];
  const next = [...all.filter(([k]) => k !== layout), [layout, [...L, p].slice(-KEEP)]].slice(-LAYOUTS);
  try {
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    // No room: they go on with what they already knew.
  }
}
/** All of it, on every layout. */
export function forget(store: Store = localStorage) {
  try {
    store.removeItem(KEY);
  } catch {
    // Nothing could be kept either.
  }
}
export const anyHabits = (store: Store = localStorage) => load(store).some(([, L]) => L.length);
