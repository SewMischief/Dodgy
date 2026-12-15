// Combining watchers' copies of one game (Plan B step 8). With up to a dozen fans, the most-agreed answer wins and
// only real splits (an even vote) are listed for the coach. Points line up by the score at their start, like staff
// copies (src/track/pointMatch.ts), and an out's time is the middle of the times the watchers gave.
import { pointSlots } from '../track/pointMatch.ts';
import type { WatchCopy, WatchJump } from './copy';

export interface OutVote {
  side: 0 | 1;
  num: string;
  /** Watchers who marked them out, of those who saw the point. */
  votes: number;
  of: number;
  out: boolean;
  /** An even vote: listed for the coach to check. */
  split: boolean;
  /** Seconds into the point (the middle of the times given). */
  s: number;
}

export interface CombinedPoint {
  start: [number, number];
  seenBy: number;
  outs: OutVote[];
  /** 0 or 1, -1 no score, undefined when not finished or split evenly. */
  win?: 0 | 1 | -1;
  winSplit: boolean;
  notes: Array<{ by: string; text: string }>;
}

export interface CombinedWatch {
  g: number;
  teams: [string, string];
  watchers: Array<{ dev: string; by: string; dropped: boolean }>;
  points: CombinedPoint[];
  jumps: Array<WatchJump & { by: string }>;
  splits: number;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};
const who = (c: WatchCopy) => c.by.trim() || 'A watcher';

/** One game from every watcher who scouted it, leaving out the ones dropped (by phone id). */
export function combineWatch(copies: WatchCopy[], g: number, dropped: string[] = []): CombinedWatch | null {
  const all = copies.map((c) => ({ c, game: c.games.find((x) => x.g === g) })).filter((x) => x.game && (x.game.points.length || x.game.jumps.length));
  if (!all.length) return null;
  const used = all.filter((x) => !dropped.includes(x.c.dev));
  const slots = pointSlots(used.map((x) => ({ points: x.game!.points.map((p) => ({ start: p.start, winner: p.win === 0 ? 'A' : p.win === 1 ? 'B' : p.win === -1 ? 'none' : undefined }) as const) })));
  let splits = 0;
  const points = slots.map((slot): CombinedPoint => {
    const seen = used.flatMap((x, k) => (slot[k] < 0 ? [] : [{ c: x.c, p: x.game!.points[slot[k]] }]));
    const players = new Map<string, { side: 0 | 1; num: string; times: number[] }>();
    for (const { p } of seen)
      for (const o of p.outs) {
        const key = o.side + ':' + o.num;
        const v = players.get(key) ?? { side: o.side, num: o.num, times: [] };
        v.times.push(o.s);
        players.set(key, v);
      }
    const outs = [...players.values()].map((v): OutVote => ({ side: v.side, num: v.num, votes: v.times.length, of: seen.length, out: v.times.length * 2 > seen.length, split: v.times.length * 2 === seen.length && seen.length > 1, s: median(v.times) })).sort((a, b) => a.s - b.s);
    const wins = new Map<number, number>();
    for (const { p } of seen) if (p.win !== undefined) wins.set(p.win, (wins.get(p.win) ?? 0) + 1);
    const ranked = [...wins.entries()].sort((a, b) => b[1] - a[1]);
    const winSplit = ranked.length > 1 && ranked[0][1] === ranked[1][1];
    splits += outs.filter((o) => o.split).length + Number(winSplit);
    return {
      start: seen[0].p.start,
      seenBy: seen.length,
      outs,
      win: ranked.length && !winSplit ? (ranked[0][0] as 0 | 1 | -1) : undefined,
      winSplit,
      notes: seen.flatMap(({ c, p }) => p.notes.map((text) => ({ by: who(c), text }))),
    };
  });
  return {
    g,
    teams: all[0].game!.teams,
    watchers: all.map((x) => ({ dev: x.c.dev, by: who(x.c), dropped: dropped.includes(x.c.dev) })),
    points,
    jumps: used.flatMap((x) => x.game!.jumps.map((j) => ({ ...j, by: who(x.c) }))).sort((a, b) => a.at - b.at),
    splits,
  };
}

/** Puts a copy in the list, replacing an older one from the same phone for the same event. */
export const withCopy = (list: WatchCopy[], c: WatchCopy) => [...list.filter((x) => !(x.dev === c.dev && x.ev === c.ev)), c];
