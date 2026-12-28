// Each scout's whole log beside the others' (combining scouts' logs, step 3): how often they agree, and one clear cause
// when a log is off all the way through. Only breakouts are compared, since they always line up.
// Pure, so it's tested on its own.
import { FIELD_LENGTH } from '../lib/types.ts';
import { type BunkerSpot, bunkerFor } from './bunkerSpots.ts';
import { teamSide } from './logic.ts';
import type { LogFix, Match, Point, TeamKey, TrackEvent } from './types';

/** Fewer breakouts than this in common say too little about a log. */
export const TOO_LITTLE = 8;
/** Mixing two bunkers up this often isn't a slip. */
const MIXED = 3;

export interface ScoutLog {
  copyId: string;
  name: string;
  /** Points they logged something in. */
  points: number;
  /** Breakouts someone else logged too, and how many of those agree. */
  of: number;
  agree: number;
  off: boolean;
  /** Two bunkers they seem to mix up, and in how many breakouts. */
  mixed?: { ids: [string, string]; at: [[number, number], [number, number]]; count: number };
}

/** Which bunker, as if every team started on the left: the same one for a team, whichever end it's on. */
const homeId = (p: Point, team: TeamKey, x: number, y: number, spots: BunkerSpot[]) => bunkerFor(teamSide(p, team) === 'left' ? x : FIELD_LENGTH - x, y, spots);

/** A copy, read with two bunkers the other way round. The copy itself is never changed. */
export function swapped(m: Match, pairs: Array<[string, string]>, spots: BunkerSpot[]): Match {
  const at = new Map(spots.map((s) => [s.id, s]));
  const to = new Map(pairs.flatMap(([a, b]) => [[a, b], [b, a]] as const));
  return {
    ...m,
    points: m.points.map((p) => {
      const moved = new Set<string>();
      const turn = (e: TrackEvent): TrackEvent => {
        const id = homeId(p, e.team, e.x, e.y, spots);
        const [a, b] = [at.get(id ?? ''), at.get(to.get(id ?? '') ?? '')];
        const who = `${e.team}:${e.player}`;
        const joined = moved.has(who);
        // Their run was drawn to the other bunker, and the next one from it: straight lines instead.
        const { path, ...bare } = e;
        if (!a || !b) return joined && path ? (moved.delete(who), bare) : e;
        moved.add(who);
        const dir = teamSide(p, e.team) === 'left' ? 1 : -1;
        return { ...bare, x: e.x + (b.x - a.x) * dir, y: e.y + b.y - a.y };
      };
      return { ...p, events: p.events.map(turn) };
    }),
  };
}

/** Where a player broke to, if this scout logged it. */
const breakout = (p: Point, key: string) => p.events.find((e) => e.kind === 'move' && e.phase === 0 && `${e.team}:${e.player}` === key);

/**
 * `rows` = the points, each with every copy's own version of it. Two logs that differ each look wrong to the other, so
 * bunkers are only called mixed up in the one that agrees least, and never with just two logs.
 */
export function compareLogs(copies: Match[], rows: Array<Map<string, Point>>, spots: BunkerSpot[] | undefined, fixes: Record<string, LogFix>): ScoutLog[] {
  const logs = copies.map((c) => ({ copyId: c.id, name: c.staffName || 'Someone', points: c.points.filter((p) => p.events.length).length, of: 0, agree: 0, off: !!fixes[c.id]?.off }) as ScoutLog);
  const said = new Map(copies.map((c) => [c.id, new Map<string, number>()]));
  if (!spots) return logs;
  for (const row of rows) {
    const keys = new Set([...row.values()].flatMap((p) => p.events.map((e) => `${e.team}:${e.player}`)));
    for (const key of keys) {
      const ids = new Map<string, string>();
      for (const [c, p] of row) {
        const e = breakout(p, key);
        const id = e && homeId(p, e.team, e.x, e.y, spots);
        if (id) ids.set(c, id);
      }
      for (const log of logs) {
        const mine = ids.get(log.copyId);
        const others = [...ids].filter(([c]) => c !== log.copyId && !fixes[c]?.off).map(([, id]) => id);
        if (!mine || !others.length) continue;
        const n = (id: string) => others.filter((x) => x === id).length;
        const top = others.reduce((a, b) => (n(b) > n(a) ? b : a));
        const right = n(mine) === n(top);
        log.of++;
        if (right) log.agree++;
        const k = `${mine}|${right ? mine : top}`;
        said.get(log.copyId)!.set(k, (said.get(log.copyId)!.get(k) ?? 0) + 1);
      }
    }
  }
  const on = logs.filter((l) => !l.off && l.of >= TOO_LITTLE);
  const least = on.length > 2 ? on.reduce((a, b) => (b.agree / b.of < a.agree / a.of ? b : a)) : undefined;
  if (!least || on.some((l) => l !== least && l.agree / l.of === least.agree / least.of)) return logs;
  const counts = said.get(least.copyId)!;
  const count = (a: string, b: string) => counts.get(`${a}|${b}`) ?? 0;
  for (const k of counts.keys()) {
    const [a, b] = k.split('|');
    if (a >= b && count(b, a)) continue;
    const n = count(a, b) + count(b, a);
    if (a === b || n < MIXED || n < 3 * (count(a, a) + count(b, b)) || n <= (least.mixed?.count ?? 0) || fixes[least.copyId]?.keep?.includes([a, b].sort().join('|'))) continue;
    const spot = (id: string): [number, number] => [spots.find((s) => s.id === id)!.x, spots.find((s) => s.id === id)!.y];
    least.mixed = { ids: [a, b], at: [spot(a), spot(b)], count: n };
  }
  return logs;
}
