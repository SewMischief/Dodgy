import type { LogFix, Match, Point, PointWinner, TeamKey, TrackEvent } from './types';
import { flipSide, lineup, other, otherEnds } from './logic';
import { type LinedUp, lineUp } from './pointMatch';
import { OPEN, samePlace, type Split, blend } from './blend';
import { type Five, mixFive } from './fives';
import { type ScoutLog, compareLogs, swapped } from './scoutLogs';
import { type BunkerSpot, bunkerFor } from './bunkerSpots';
import { type Own, isOwn, toOwn, untimed } from './ownSteps';

// Several staff log the same match on their own iPads. Their copies share a match key, and are never changed: the
// combined game is worked out fresh each time, and only what someone picked is saved.
// - Points are lined up by when they were played, or by what was logged (pointMatch.ts). A missed one leaves a gap.
// - Where players have steps of their own, the copies fill each other's gaps, player by player (blend.ts).
// - Points with only team moments (before v3.89) can't be mixed: each player's whole log comes from one copy.

/** One side of a disagreement. */
export interface ConflictOption {
  copyIds: string[];
  /** The scouts who say so. */
  names: string[];
  text: string;
  /** `won`: the team, or 'none' for no point. */
  winner?: PointWinner;
  /** `five`: the players only this side has. */
  players?: string[];
  /** Where that is, and the run there. */
  at?: [number, number];
  path?: number[];
}

export interface Conflict {
  id: string;
  pointIndex: number;
  /** Not there when it's about who won. */
  team?: TeamKey;
  /** Only when it's about one player. */
  player?: string;
  /** `log` = an older point, where one scout's whole log counts for this player. `won` = who won it. `five` = who played. `same` = whether two scouts' points are one. */
  what: Split['what'] | 'log' | 'won' | 'five' | 'same';
  options: ConflictOption[];
  /** What counts now: a copy, two joined by BOTH, OPEN, or empty until someone picks. */
  chosen: string;
  /** Someone picked. */
  settled: boolean;
}

/** The field a game was played on: its bunkers, and what a spot is called. */
export interface Field {
  spots: BunkerSpot[];
  name: (x: number, y: number) => string | undefined;
}

export interface Combined {
  key: string;
  match: Match;
  copies: Match[];
  conflicts: Conflict[];
  /** Every scout's log beside the others'. Empty with just one. */
  logs: ScoutLog[];
  /** Players a scout logged something for, when nobody can say who they were. That part is left out. */
  unplaced: Array<{ pointIndex: number; team: TeamKey; name: string; count: number }>;
}

/** Turn a copy round so its team A is the same team as the base copy's team A. */
function align(base: Match, c: Match): Match {
  if (c.teamA === base.teamA) return c;
  const swapK = (k: TeamKey): TeamKey => other(k);
  const swapEv = (e: TrackEvent): TrackEvent => ({ ...e, team: swapK(e.team), by: e.by ? { ...e.by, team: swapK(e.by.team) } : undefined });
  return {
    ...c,
    teamA: c.teamB,
    teamB: c.teamA,
    pitA: flipSide(c.pitA),
    timeoutsA: c.timeoutsB,
    timeoutsB: c.timeoutsA,
    ...(c.picks && { picks: Object.fromEntries(Object.entries(c.picks).map(([k, v]) => [k.replace(/:([AB]):/, (_, t: TeamKey) => `:${swapK(t)}:`), v])) }),
    watching: c.watching === 'both' || !c.watching ? c.watching : swapK(c.watching),
    points: c.points.map((p) => ({
      ...p,
      sideA: flipSide(p.sideA),
      lineupA: p.lineupB,
      lineupB: p.lineupA,
      shortA: p.shortB,
      shortB: p.shortA,
      breakoutA: p.breakoutB,
      breakoutB: p.breakoutA,
      winner: p.winner === 'A' || p.winner === 'B' ? swapK(p.winner) : p.winner,
      start: p.start && [p.start[1], p.start[0]],
      events: p.events.map(swapEv),
      ...(p.steps && { steps: Object.fromEntries(Object.entries(p.steps).map(([k, v]) => [swapK(k[0] as TeamKey) + k.slice(1), v])) }),
      ...(p.watch && { watch: p.watch.map((s) => (s.team ? { ...s, team: swapK(s.team) } : s)) }),
    })),
  };
}

const outSummary = (evs: TrackEvent[]) => {
  const o = evs.find((e) => e.kind === 'out');
  return o ? `Out in ${['breakout', 'mid game', 'close-out'][o.phase]}, moment ${o.beat}` : 'Not marked out';
};

/** One side of a split, in words. */
function sayOption(what: Split['what'], o: Split['options'][number], n: number, field?: Field): string {
  const place = (o.at && field?.name(...o.at)) || `Spot ${n + 1}`;
  return { breakout: place, spot: place, out: o.yes ? 'Out' : 'Still in after that', when: o.yes ? 'Out on the break' : 'Out later' }[what];
}

/** What most of them say. A tie goes to the first. */
function most<T>(list: T[]): T {
  const n = new Map<T, number>();
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/** A scout's version of a point, with its players as who they really are. What's about nobody known is left out. */
function renamed(p: Point, T: TeamKey, five: Five, copyId: string): Point {
  const who = five.who.get(copyId)!;
  const is = (x: string) => (who.has(x) ? who.get(x)! : x);
  const changed = [...who].some(([a, b]) => a !== b);
  if (!changed) return p;
  const key = (k: string) => (k[0] === T ? is(k.slice(2)) && `${T}:${is(k.slice(2))}` : k);
  return {
    ...p,
    [T === 'A' ? 'lineupA' : 'lineupB']: lineup(p, T).map(is).filter(Boolean),
    events: p.events.flatMap((e): TrackEvent[] => {
      const player = e.team === T ? is(e.player) : e.player;
      if (!player) return [];
      const by = e.by?.team === T ? is(e.by.player) : e.by?.player;
      return [{ ...e, player, ...(e.by && { by: by ? { ...e.by, player: by } : undefined }) }];
    }),
    ...(p.steps && { steps: Object.fromEntries(Object.entries(p.steps).flatMap(([k, v]) => (key(k) ? [[key(k), v]] : []))) }),
    ...(p.watch && { watch: p.watch.flatMap((s) => (s.team !== T || !s.player ? [s] : is(s.player) ? [{ ...s, player: is(s.player)! }] : [])) }),
  };
}
type Row = Map<string, Point>;
const played = (p: Point) => !!p.started || !!p.done || !!p.events.length;
/** A game's points, without the one that waits after the last result. */
export function begun(points: Point[]): Point[] {
  let n = points.length;
  while (n && !played(points[n - 1])) n--;
  return points.slice(0, n);
}
/** Settles who was on the field for one team in one point, and gives every scout's version those players. */
function sameFive(row: Row, T: TeamKey, field: Field | undefined, pick?: string): { row: Row; five: Five } {
  const bunker = (q: { x: number; y: number }) => field && bunkerFor(q.x, q.y, field.spots);
  // Who's filled in for a point someone hasn't started is only left over from their last one.
  const some = [...row.values()].some(played);
  const five = mixFive(
    [...row].map(([id, p]) => ({
      id,
      ids: played(p) || !some ? lineup(p, T) : [],
      short: T === 'A' ? p.shortA : p.shortB,
      at: new Map(p.events.flatMap((e) => (e.team === T && e.kind === 'move' && e.phase === 0 ? [[e.player, e] as const] : []))),
      did: new Set(p.events.flatMap((e) => (e.team === T ? [e.player] : []))),
    })),
    (a, b) => samePlace({ ...a, bunker: bunker(a) }, { ...b, bunker: bunker(b) }),
    pick,
  );
  if (!some) five.split = undefined;
  return { row: new Map([...row].map(([id, p]) => [id, renamed(p, T, five, id)])), five };
}

/** Answers to whether two scouts' points are one. */
const [ONE, TWO] = ['one', 'two'];
const sameId = (copies: Match[], ...of: Array<[number, number]>) => `${of.map(([c, i]) => copies[c].points[i].id).sort().join('+')}:same`;

/** The game's points in order, each with every copy's own version of it, all from the same ends. */
function lined(copies: Match[], picks: Record<string, string>): { rows: Array<Map<string, Point>> } & Pick<LinedUp, 'off' | 'late' | 'doubts'> {
  const { slots, ...rest } = lineUp(copies, (a, b) => {
    const said = picks[sameId(copies, a, b)];
    return said === ONE || said === TWO ? said === ONE : undefined;
  });
  const rows = slots.map((slot) => {
    const row = new Map(copies.flatMap((c, k) => (slot[k] < 0 ? [] : [[c.id, c.points[slot[k]]] as const])));
    // A scout with the wrong start side drew everyone from the wrong end: turned round, it's the same thing.
    const sideA = most([...row.values()].map((p) => p.sideA));
    for (const [id, p] of row) if (p.sideA !== sideA) row.set(id, otherEnds(p));
    return row;
  });
  return { rows, ...rest };
}

/** A scout sent their log again: what was settled here on the copy it replaces still counts. */
export const keepAnswers = (here: Match, sent: Match): Match => ({
  ...sent,
  ...((here.picks || sent.picks) && { picks: { ...sent.picks, ...here.picks } }),
  ...((here.same || sent.same) && { same: newest(here.same, sent.same) }),
  ...((here.fixes || sent.fixes) && { fixes: joinFixes(here.fixes, sent.fixes) }),
});
function newest(...all: Array<Match['same']>): NonNullable<Match['same']> {
  const out: NonNullable<Match['same']> = {};
  for (const same of all) for (const [id, s] of Object.entries(same ?? {})) if (!out[id] || s.at > out[id].at) out[id] = s;
  return out;
}
/** Whole-log fixes from several copies. The first to say something about a log wins. */
function joinFixes(...all: Array<Match['fixes']>): Record<string, LogFix> {
  const out: Record<string, LogFix> = {};
  for (const fixes of all) for (const [id, f] of Object.entries(fixes ?? {})) out[id] = { ...f, ...out[id] };
  return out;
}

export function combine(copies: Match[], field?: Field): Combined {
  const sorted = [...copies].sort((a, b) => Number(!!a.imported) - Number(!!b.imported) || a.createdAt - b.createdAt);
  const base = sorted[0];
  if (sorted.length === 1) return { key: base.key, match: base, copies: sorted, conflicts: [], logs: [], unplaced: [] };
  // What was settled is merged from every copy, the base's own first, so it counts on any scout's device.
  const fixes = joinFixes(...sorted.map((c) => c.fixes));
  const read = sorted.map((c) => {
    const turned = align(base, c);
    const swap = fixes[c.id]?.swap;
    return swap && field ? swapped(turned, swap, field.spots) : turned;
  });
  const on = read.filter((c) => !fixes[c.id]?.off);
  const all = on.length ? on : read;
  const picks = { ...(base.picks ?? {}) };
  for (const c of all) Object.assign(picks, c.picks ?? {}, base.picks ?? {});
  const { rows, off, late, doubts } = lined(all, picks);
  const where = (x: number, y: number) => field && bunkerFor(x, y, field.spots);
  const conflicts: Conflict[] = [];
  const unplaced: Combined['unplaced'] = [];
  const points: Point[] = [];
  // Which scout is first never depends on whose device this is, so every device shows the same players.
  const inOrder = [...sorted].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)).map((c) => c.id);
  const five = (row: Row, T: TeamKey) => {
    const seen = new Map(inOrder.flatMap((id) => (row.has(id) ? [[id, row.get(id)!] as const] : [])));
    return sameFive(seen, T, field, [...row.values()].map((p) => picks[`${p.id}:${T}:five`]).find(Boolean));
  };
  const known: Row[] = [];

  rows.forEach((was, i) => {
    const A = five(was, 'A');
    const B = five(A.row, 'B');
    known.push(B.row);
    const at = new Map(B.row);
    const pt = (c: Match) => at.get(c.id)!;
    const have = all.filter((c) => at.has(c.id));
    const pointIds = have.map((c) => pt(c).id);
    const own = have.some((c) => isOwn(pt(c)));
    // One scout's steps and another's team moments: the moments become each player's own order too.
    if (own)
      for (const c of have) {
        const p = toOwn(pt(c));
        // A copy whose clock was touched has no times to add; which copy that was can't be told once they're one.
        at.set(c.id, p.cut ? untimed(p) : p);
      }
    // Point result and players: the first copy that finished the point with the result most of them have.
    const done = have.filter((c) => pt(c).done);
    const names = (ids: string[]) => ids.map((id) => have.find((c) => c.id === id)!.staffName || 'Someone');
    const spot = { pointIndex: points.length };
    const answer = (what: string) => pointIds.map((p) => picks[`${p}:${what}`]).find(Boolean) ?? '';
    for (const d of doubts.filter((x) => x.slot === i)) {
      const id = sameId(all, d.a, d.b);
      conflicts.push({ ...spot, id, what: 'same', options: [ONE, TWO].map((x) => ({ copyIds: [x], names: [d.a, d.b].map(([k]) => all[k].staffName || 'Someone'), text: x === ONE ? 'One point' : 'Two points' })), chosen: picks[id] ?? '', settled: !!picks[id] });
    }
    const sides = [...new Set(done.map((c) => pt(c).winner))].filter((w) => w !== undefined).map((w) => done.filter((c) => pt(c).winner === w)).sort((a, b) => b.length - a.length);
    const sure = sides.length < 2 || sides[0].length * 2 > sides.flat().length;
    const said = sure ? '' : answer('won');
    const right = sure ? sides[0] : sides.find((s) => s.some((c) => c.id === said));
    if (!sure) {
      const options = sides.map((s) => ({ copyIds: s.map((c) => c.id), names: names(s.map((c) => c.id)), text: '', winner: pt(s[0]).winner }));
      conflicts.push({ ...spot, id: `${pointIds[0]}:won`, what: 'won', options, chosen: right || said === OPEN ? said : '', settled: !!right || said === OPEN });
    }
    const head = right?.[0] ?? done[0] ?? have[0];
    const hp = pt(head);
    const merged: Point = { ...hp, events: [], beats: [...hp.beats] as Point['beats'], lineupA: A.five.ids, lineupB: B.five.ids, ...(!sure && !right && { winner: undefined, cause: undefined, tied: true as const }) };
    for (const [T, f] of [['A', A.five], ['B', B.five]] as const) {
      if (f.split) conflicts.push({ ...spot, id: `${pointIds[0]}:${T}:five`, team: T, what: 'five', options: f.split.options.map((o) => ({ copyIds: o.copies, names: names(o.copies), text: '', players: o.players })), chosen: f.split.pick ?? '', settled: !!f.split.pick });
      for (const c of have) {
        const did = new Set(was.get(c.id)!.events.flatMap((e) => (e.team === T ? [e.player] : [])));
        const count = [...f.who.get(c.id)!].filter(([x, to]) => !to && did.has(x)).length;
        if (count) unplaced.push({ ...spot, team: T, name: names([c.id])[0], count });
      }
    }
    for (const c of have) {
      const p = pt(c);
      merged.beats = merged.beats.map((b, k) => Math.max(b, p.beats[k])) as Point['beats'];
      if (p.started) merged.started = true;
    }

    const steps: Own['steps'] = {};
    const from: Record<string, string> = {};
    const open: NonNullable<Point['open']> = {};
    // Times are on each scout's own clock: these put them side by side, only to see who saw the same thing.
    const sources = own
      ? have.map((c) => {
          const p = pt(c) as Own;
          const o = off[all.indexOf(c)];
          return { id: c.id, p, ...(o !== undefined && !late.has(`${i}:${all.indexOf(c)}`) && p.began !== undefined && !p.film && !p.cut && { shift: p.began + o }) };
        })
      : [];
    (['A', 'B'] as TeamKey[]).forEach((T) => {
      const owner = have.find((c) => c.watching === T) ?? have.find((c) => c.watching === 'both') ?? have[0];
      const players = new Set<string>(lineup(merged, T));
      for (const c of have) for (const e of pt(c).events) if (e.team === T) players.add(e.player);
      for (const P of players) {
        const key = `${T}:${P}`;
        const evsOf = (c: Match) => pt(c).events.filter((e) => e.team === T && e.player === P);
        const withEv = have.filter((c) => evsOf(c).length || pt(c).steps?.[key]?.length);
        if (!withEv.length) continue;
        // Older picks were for one scout's whole log of a player, and before v3.95 went by the point's place in the game.
        const old = [...pointIds.map((p) => picks[`${p}:${key}`]), picks[`${i}:${key}`]].find((x) => withEv.some((c) => c.id === x));
        const about = { pointIndex: points.length, team: T, player: P };
        // Whose log leads: the one picked, else the scout on this team, else whoever saw something.
        const lead = old ?? (withEv.includes(owner) && evsOf(owner).length ? owner : withEv.find((c) => evsOf(c).length) ?? withEv[0]).id;
        if (own) {
          const saved = (id: string) => pointIds.map((p) => picks[`${p}:${key}:${id}`]).find(Boolean) ?? old;
          const b = blend(sources, { team: T, player: P }, where, lead, saved);
          merged.events.push(...b.events.map((e) => ({ ...e })));
          steps[key] = b.steps;
          from[key] = lead;
          if (b.open) open[key] = b.open;
          for (const { id, what, options, pick } of b.splits)
            conflicts.push({ ...about, id: `${pointIds[0]}:${key}:${id}`, what, options: options.map((o, n) => ({ copyIds: o.copies, names: names(o.copies), text: sayOption(what, o, n, field), at: o.at, path: o.path })), chosen: pick ?? '', settled: !!pick });
        } else {
          const sides = new Map<string, string[]>();
          for (const c of withEv) sides.set(outSummary(evsOf(c)), [...(sides.get(outSummary(evsOf(c))) ?? []), c.id]);
          const saved = pointIds.map((p) => picks[`${p}:${key}:log`]).find((x) => withEv.some((c) => c.id === x)) ?? old;
          if (sides.size > 1) conflicts.push({ ...about, id: `${pointIds[0]}:${key}:log`, what: 'log', options: [...sides].map(([text, ids]) => ({ copyIds: ids, names: names(ids), text })), chosen: saved ?? lead, settled: !!saved });
          merged.events.push(...evsOf(have.find((c) => c.id === (saved ?? lead))!).map((e) => ({ ...e })));
        }
      }
    });
    if (own) {
      merged.steps = steps;
      if (Object.keys(open).length) merged.open = open;
      const by = [...new Set(Object.values(from))];
      // Two scouts' taps can't be put in one order. All from one scout: that copy's own clock says how long it lasted.
      if (by.length > 1) merged.from = from;
      else {
        const only = have.find((c) => c.id === by[0]);
        if (only) Object.assign(merged, { clock: pt(only).clock, cut: pt(only).cut, film: pt(only).film, watch: pt(only).watch });
      }
    }
    // Shooter credit from anyone fills a gap in the chosen log.
    for (const e of merged.events) {
      if (e.kind !== 'out' || e.by) continue;
      const o = have.flatMap((c) => pt(c).events).find((x) => x.kind === 'out' && x.team === e.team && x.player === e.player && x.by);
      if (o) e.by = o.by;
    }
    points.push(merged);
  });

  return {
    key: base.key,
    match: { ...base, points, picks, fixes, timeoutsA: Math.max(...all.map((c) => c.timeoutsA)), timeoutsB: Math.max(...all.map((c) => c.timeoutsB)) },
    copies: sorted,
    conflicts,
    logs: compareLogs(read, on.length === read.length ? known : lined(read, picks).rows.map((r) => five(five(r, 'A').row, 'B').row), field?.spots, fixes),
    unplaced,
  };
}

/** `games` = the logs of each game (sameGame.ts). `fieldOf` = the field it was on, asked for only when it has more than one log. */
export const combineAll = (games: Match[][], fieldOf?: (m: Match) => Field | undefined): Combined[] =>
  games.map((c) => combine(c, c.length > 1 ? fieldOf?.(c[0]) : undefined)).sort((a, b) => b.match.createdAt - a.match.createdAt);
