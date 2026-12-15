// What a watcher scouts and sends back (Plan B step 8). Points carry the score at their start (shown on the
// watcher page and fixable to match the board) and taps carry seconds into the point, never the phone's clock.
export interface WatchOut {
  /** 0 = the game's first team, 1 = the second. */
  side: 0 | 1;
  /** Jersey number. */
  num: string;
  /** Seconds into the point. */
  s: number;
}

export interface WatchPoint {
  start: [number, number];
  outs: WatchOut[];
  /** Who won: 0 or 1, -1 for no score. Unset while the point is running. */
  win?: 0 | 1 | -1;
  notes: string[];
}

/** "Jump in here": a note from a moment, with the score only if the watcher saw it. */
export interface WatchJump {
  at: number;
  score?: [number, number];
  text: string;
}

export interface WatchGame {
  /** The game's place in the event's schedule. */
  g: number;
  /** Both team names, to check it's still the same game. */
  teams: [string, string];
  points: WatchPoint[];
  jumps: WatchJump[];
}

export interface WatchCopy {
  kind: 'dodgy-watch';
  v: 1;
  /** The event (tournament) id from the link. */
  ev: string;
  /** The watcher's name, if they gave one. */
  by: string;
  /** A random id for this phone, so two copies from one watcher replace each other. */
  dev: string;
  at: number;
  games: WatchGame[];
  /** Notes about a team, not one game: tendencies, habits, plans overheard. */
  notes: Array<{ team: string; text: string; at: number }>;
}

export const emptyCopy = (ev: string, dev: string): WatchCopy => ({ kind: 'dodgy-watch', v: 1, ev, by: '', dev, at: 0, games: [], notes: [] });

/** The score the next point starts at: the last point's start plus its result. */
export function nextStart(points: WatchPoint[]): [number, number] {
  const last = points[points.length - 1];
  if (!last) return [0, 0];
  const [a, b] = last.start;
  return last.win === 0 ? [a + 1, b] : last.win === 1 ? [a, b + 1] : [a, b];
}

const str = (x: unknown, max: number) => typeof x === 'string' && x.length <= max;
const score = (x: unknown) => Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0 && n < 100);

/** Checks a copy brought in from a watcher's phone: its shape, sizes, and text. Anything else is turned away. */
export function checkCopy(c: unknown): c is WatchCopy {
  const w = c as WatchCopy;
  return (
    w?.kind === 'dodgy-watch' && w.v === 1 && str(w.ev, 80) && str(w.by, 60) && str(w.dev, 40) && Number.isFinite(w.at) &&
    Array.isArray(w.games) && w.games.length <= 100 &&
    w.games.every(
      (g) =>
        Number.isInteger(g?.g) && Array.isArray(g.teams) && g.teams.length === 2 && g.teams.every((t) => str(t, 80)) &&
        Array.isArray(g.points) && g.points.length <= 60 &&
        g.points.every((p) => score(p?.start) && (p.win === undefined || [0, 1, -1].includes(p.win)) && Array.isArray(p.notes) && p.notes.length <= 20 && p.notes.every((t) => str(t, 2000)) && Array.isArray(p.outs) && p.outs.length <= 20 && p.outs.every((o) => (o?.side === 0 || o?.side === 1) && str(o.num, 6) && Number.isFinite(o.s) && o.s >= 0 && o.s < 3600)) &&
        Array.isArray(g.jumps) && g.jumps.length <= 50 && g.jumps.every((j) => Number.isFinite(j?.at) && str(j.text, 2000) && (j.score === undefined || score(j.score))),
    ) &&
    Array.isArray(w.notes) && w.notes.length <= 100 && w.notes.every((n) => str(n?.team, 80) && str(n.text, 2000) && Number.isFinite(n.at))
  );
}
