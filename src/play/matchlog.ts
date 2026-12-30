// Game stats (Goldy, Dec 24): what everyone did in a match against the computer. Where they ran, the bunkers they used and for
// how long, when they bumped, and who shot at them from where. It's from the game, so it has its own place on the device and never
// mixes with real scouting. Times are seconds from the start of a point. Places are field feet. Bunkers are places in the game's list.

/** Someone at one time. A body keeps its number when you carry on as a teammate. */
export interface Seen { id: number; side: number; x: number; y: number; bunker: number; settled: boolean; out: boolean }
export interface Stay { b: number; t: number; s: number }
export interface Shots { by: number; from: number; x: number; y: number; at: number; tx: number; ty: number; n: number; hit?: true }
export interface Runner {
  side: number;
  /** x, y, x, y, a new spot each time they've moved 2 feet. */
  path: number[];
  stays: Stay[];
  out?: { t: number; by: number };
  /** When you carried on as this player. */
  you?: number;
}
export interface Point { secs: number; won: number; players: Runner[]; shots: Shots[]; /** The opponent's level, which can change between points. */ level?: string }
export interface GameLog<B = unknown> {
  id: string; at: number; layout: string; size: number; /** Every level played, like 'D3 and Pro'. */ level: string; score: number[];
  /** The bunkers as they stood, so a saved game still draws after its field changes. */
  bunkers: B[];
  points: Point[];
  /** From Plays: its name, and what each player is called there. */
  play?: string;
  names?: string[];
}

/** An unlimited match can go on for hours. The last points are the ones kept. */
export const MAX_POINTS = 20;
export const MAX_GAMES = 10;
const KEY = 'dodgy:fps:stats';
const tenth = (v: number) => Math.round(v * 10) / 10;

/** Which player a shot is meant for: the one closest to the line it leaves on, within 4 feet of it. */
export function aimedAt<P extends { x: number; y: number }>(x: number, y: number, a: number, foes: P[]): P | null {
  let best: P | null = null;
  let off = 4;
  for (const p of foes) {
    const dx = p.x - x;
    const dy = p.y - y;
    const side = Math.abs(dy * Math.cos(a) - dx * Math.sin(a));
    if (dx * Math.cos(a) + dy * Math.sin(a) > 0 && side < off) [best, off] = [p, side];
  }
  return best;
}

/** Writes down one point as it's played. */
export class PointLog {
  private r: (Runner & { now: (Stay & { last: number }) | null; bunker: number })[] = [];
  private shots = new Map<string, Shots>();

  see(t: number, all: Seen[]) {
    for (const p of all) {
      const r = (this.r[p.id] ??= { side: p.side, path: [], stays: [], now: null, bunker: -1 });
      if (p.out) continue;
      r.bunker = p.bunker;
      const k = r.path.length;
      if (!k || Math.hypot(p.x - r.path[k - 2], p.y - r.path[k - 1]) >= 2) r.path.push(Math.round(p.x), Math.round(p.y));
      if (p.settled && p.bunker >= 0) {
        if (r.now?.b === p.bunker) r.now.last = t;
        else {
          this.leave(r);
          r.now = { b: p.bunker, t, s: 0, last: t };
        }
      } else if (r.now && t - r.now.last > 0.8) this.leave(r);
    }
  }
  // A second or more at a bunker counts. Stepping out and back into the same one is still one stay.
  private leave(r: (typeof this.r)[number]) {
    const w = r.now;
    r.now = null;
    if (!w || w.last - w.t < 1) return;
    const was = r.stays.at(-1);
    if (was?.b === w.b) was.s = tenth(w.last - was.t);
    else r.stays.push({ b: w.b, t: tenth(w.t), s: tenth(w.last - w.t) });
  }
  shot(by: number, x: number, y: number, target: { id: number; x: number; y: number }) {
    const from = this.r[by]?.bunker ?? -1;
    const key = [by, from, target.id, this.r[target.id]?.bunker].join();
    const s = this.shots.get(key);
    if (s) s.n++;
    else this.shots.set(key, { by, from, x: Math.round(x), y: Math.round(y), at: target.id, tx: Math.round(target.x), ty: Math.round(target.y), n: 1 });
    return key;
  }
  /** `x`, `y` is where the shot that hit left from. */
  hit(t: number, id: number, by: number, x: number, y: number, at: { x: number; y: number }, key?: string) {
    const r = this.r[id];
    if (!r || r.out) return;
    if (r.now) r.now.last = t;
    this.leave(r);
    r.out = { t: tenth(t), by };
    const s = this.shots.get(key ?? '');
    // A shot sent down a lane before they ran into it wasn't meant for them, but it still got them
    const k = s?.at === id ? key! : this.shot(by, x, y, { id, ...at });
    // The one that hit is the line worth drawing
    Object.assign(this.shots.get(k)!, { x: Math.round(x), y: Math.round(y), tx: Math.round(at.x), ty: Math.round(at.y), hit: true });
  }
  you(t: number, id: number) {
    if (this.r[id]) this.r[id].you = tenth(t);
  }
  end(t: number, won: number): Point {
    for (const r of this.r)
      if (!r.out) {
        if (r.now && t - r.now.last < 0.8) r.now.last = t;
        this.leave(r);
      }
    return { secs: tenth(t), won, players: this.r.map(({ now: _, bunker: __, ...r }) => r), shots: [...this.shots.values()] };
  }
}

export const playerName = (id: number, size: number) => (id >= size ? `Opp ${id - size + 1}` : id ? `Teammate ${id + 1}` : 'You');

export interface Sums {
  /** Bunkers they used. In one point they're in order, over more points the most time comes first. */
  stays: { b: number; s: number; n: number; t: number }[];
  /** Where they stopped first, and how long it took on average. */
  breaks: { b: number; n: number; t: number }[];
  bumps: number;
  outs: number;
  /** Who shot at them, and from where. The most shots come first. */
  shots: Shots[];
}

/** One player over some points. */
export function sumUp(points: Point[], id: number): Sums {
  const stays = new Map<number, Sums['stays'][number]>();
  const breaks = new Map<number, Sums['breaks'][number]>();
  const shots = new Map<string, Shots & { most: number }>();
  let bumps = 0;
  let outs = 0;
  for (const pt of points) {
    const r = pt.players[id];
    if (!r) continue;
    if (r.out) outs++;
    bumps += Math.max(0, r.stays.length - 1);
    r.stays.forEach((s, i) => {
      const was = stays.get(s.b);
      if (was) [was.s, was.n] = [tenth(was.s + s.s), was.n + 1];
      else stays.set(s.b, { b: s.b, s: s.s, n: 1, t: s.t });
      if (i) return;
      const b = breaks.get(s.b);
      if (b) [b.t, b.n] = [(b.t * b.n + s.t) / (b.n + 1), b.n + 1];
      else breaks.set(s.b, { b: s.b, n: 1, t: s.t });
    });
    for (const s of pt.shots) {
      if (s.at !== id) continue;
      const key = s.by + ',' + s.from;
      const was = shots.get(key);
      // One line for each place: the shot that hit, or where most of them went
      const most = s.hit ? Infinity : s.n;
      if (!was) shots.set(key, { ...s, most });
      else shots.set(key, { ...(most > was.most ? { ...s, most } : was), n: was.n + s.n });
    }
  }
  const list = [...stays.values()];
  if (points.length > 1) list.sort((a, b) => b.s - a.s);
  return {
    stays: list,
    breaks: [...breaks.values()].sort((a, b) => b.n - a.n),
    bumps,
    outs,
    shots: [...shots.values()].map(({ most: _, ...s }) => s).sort((a, b) => b.n - a.n),
  };
}

export function loadGames<B>(store: Pick<Storage, 'getItem'> = localStorage): GameLog<B>[] {
  try {
    const all: unknown = JSON.parse(store.getItem(KEY) ?? '[]');
    return Array.isArray(all) ? all.filter((g) => Array.isArray(g?.points) && Array.isArray(g?.bunkers) && Array.isArray(g?.score)) : [];
  } catch {
    return [];
  }
}

/** False when there's no room, and then what was saved before is still there. */
export function saveGames(games: GameLog[], store: Pick<Storage, 'setItem'> = localStorage): boolean {
  if (games.length > MAX_GAMES) return false;
  try {
    store.setItem(KEY, JSON.stringify(games));
    return true;
  } catch {
    return false;
  }
}
