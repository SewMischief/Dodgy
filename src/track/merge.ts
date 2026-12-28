import type { Match, Point, TeamKey, TrackEvent } from './types';
import { flipSide, lineup, other, otherEnds } from './logic';
import { lineUp } from './pointMatch';
import { type Blended, type Split, blend } from './blend';
import { type BunkerSpot, bunkerFor } from './bunkerSpots';
import { type Own, isOwn, toOwn, untimed } from './ownSteps';

// Several staff log the same match on their own iPads. Their copies share a match key, and are never changed: the
// combined game is worked out fresh each time, and only what someone picked is saved.
// - Points are lined up by when they were played, or by what was logged (pointMatch.ts). A missed one leaves a gap.
// - Where players have steps of their own, the copies fill each other's gaps, player by player (blend.ts).
// - Points with only team moments (before v3.89) can't be mixed: each player's whole log comes from one copy.

export interface ConflictOption {
  copyId: string;
  staffName: string;
  summary: string;
}

export interface Conflict {
  id: string;
  pointIndex: number;
  team: TeamKey;
  player: string;
  options: ConflictOption[];
  /** The copy that counts now. Empty = nobody's, until someone picks. */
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

/** What each scout says, where they disagree. */
function sayings(splits: Split[], field?: Field): Map<string, string> {
  const out = new Map<string, string[]>();
  for (const { what, options } of splits)
    options.forEach((o, n) => {
      const place = (o.at && field?.name(...o.at)) || `spot ${n + 1}`;
      const text = { breakout: `Broke to ${place}`, spot: `Moved to ${place}`, out: o.yes ? 'Out' : 'Still in after that', when: o.yes ? 'Out on the break' : 'Out later' }[what];
      for (const c of o.copies) out.set(c, [...(out.get(c) ?? []), text]);
    });
  return new Map([...out].map(([c, t]) => [c, t.join(', ')]));
}

/** What most of them say. A tie goes to the first. */
function most<T>(list: T[]): T {
  const n = new Map<T, number>();
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

export function combine(copies: Match[], field?: Field): Combined {
  const sorted = [...copies].sort((a, b) => Number(!!a.imported) - Number(!!b.imported) || a.createdAt - b.createdAt);
  const base = sorted[0];
  if (sorted.length === 1) return { key: base.key, match: base, copies: sorted, conflicts: [] };
  const all = sorted.map((c) => align(base, c));
  const picks = { ...(base.picks ?? {}) };
  for (const c of all) Object.assign(picks, c.picks ?? {}, base.picks ?? {});
  const { slots, off } = lineUp(all);
  const where = (x: number, y: number) => field && bunkerFor(x, y, field.spots);
  const conflicts: Conflict[] = [];
  const points: Point[] = [];

  for (let i = 0; i < slots.length; i++) {
    // Each copy's own point for this slot.
    const at = new Map<Match, Point>();
    all.forEach((c, k) => slots[i][k] >= 0 && at.set(c, c.points[slots[i][k]]));
    const pt = (c: Match) => at.get(c)!;
    const have = all.filter((c) => at.has(c));
    if (!have.length) continue;
    // Everyone's own copy comes first on their own device, so an answer is looked for under each copy's point.
    const pointIds = have.map((c) => pt(c).id);
    // A scout with the wrong start side drew everyone from the wrong end: turned round, it's the same thing.
    const sideA = most(have.map((c) => pt(c).sideA));
    for (const c of have) if (pt(c).sideA !== sideA) at.set(c, otherEnds(pt(c)));
    // One scout's steps and another's team moments: the moments become each player's own order too.
    const own = have.some((c) => isOwn(pt(c)));
    if (own)
      for (const c of have) {
        const p = toOwn(pt(c));
        // A copy whose clock was touched has no times to add; which copy that was can't be told once they're one.
        at.set(c, p.cut ? untimed(p) : p);
      }
    // Point result and players: the first copy that finished the point with the result most of them have.
    const done = have.filter((c) => pt(c).done);
    const won = done.length ? most(done.map((c) => pt(c).winner)) : undefined;
    const head = done.find((c) => pt(c).winner === won) ?? have[0];
    const hp = pt(head);
    const merged: Point = { ...hp, events: [], beats: [...hp.beats] as Point['beats'] };
    for (const c of have) {
      const p = pt(c);
      if (!merged.lineupA.length && p.lineupA.length) merged.lineupA = p.lineupA;
      if (!merged.lineupB.length && p.lineupB.length) merged.lineupB = p.lineupB;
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
          return { id: c.id, p, ...(o !== undefined && p.began !== undefined && !p.film && !p.cut && { shift: p.began + o }) };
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
        const id = `${pointIds[0]}:${key}`;
        // Picks from before v3.95 went by the point's place in the game.
        const pick = [...pointIds.map((p) => picks[`${p}:${key}`]), picks[`${i}:${key}`]].find((x) => x && withEv.some((c) => c.id === x));
        const conflict = (sums: Map<string, string>, chosen: string) =>
          conflicts.push({
            id,
            pointIndex: points.length,
            team: T,
            player: P,
            options: withEv.filter((c) => sums.has(c.id)).map((c) => ({ copyId: c.id, staffName: c.staffName || 'Someone', summary: sums.get(c.id)! })),
            chosen,
            settled: !!pick,
          });
        // Whose log leads: the one picked, else the scout on this team, else whoever saw something.
        const lead = pick ?? (withEv.includes(owner) && evsOf(owner).length ? owner : withEv.find((c) => evsOf(c).length) ?? withEv[0]).id;
        if (own) {
          const b: Blended = blend(sources, { team: T, player: P }, where, lead, pick);
          merged.events.push(...b.events.map((e) => ({ ...e })));
          steps[key] = b.steps;
          from[key] = lead;
          if (b.open) open[key] = b.open;
          if (b.splits.length) conflict(sayings(b.splits, field), pick ?? '');
        } else {
          const sums = new Map(withEv.map((c) => [c.id, outSummary(evsOf(c))]));
          if (new Set(sums.values()).size > 1) conflict(sums, lead);
          merged.events.push(...evsOf(have.find((c) => c.id === lead)!).map((e) => ({ ...e })));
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
  }

  return {
    key: base.key,
    match: { ...base, points, picks, timeoutsA: Math.max(...all.map((c) => c.timeoutsA)), timeoutsB: Math.max(...all.map((c) => c.timeoutsB)) },
    copies: sorted,
    conflicts,
  };
}

/** `fieldOf` = the field a game was on, asked for only when it has more than one copy. */
export function combineAll(matches: Match[], fieldOf?: (m: Match) => Field | undefined): Combined[] {
  const g = new Map<string, Match[]>();
  for (const m of matches) g.set(m.key, [...(g.get(m.key) ?? []), m]);
  return [...g.values()].map((c) => combine(c, c.length > 1 ? fieldOf?.(c[0]) : undefined)).sort((a, b) => b.match.createdAt - a.match.createdAt);
}
