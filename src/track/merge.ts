import type { Match, Point, TeamKey, TrackEvent } from './types';
import { flipSide, lineup, other } from './logic';
import { pointSlots } from './pointMatch';
import { type Own, isOwn, toOwn, untimed } from './ownSteps';

// Several staff log the same match on their own iPads. Their copies share a match key.
// Nothing is overwritten: the combined view picks, for each player in each point, whose log to use.
// Points are lined up by the score at their start (src/track/pointMatch.ts), so a missed point leaves a gap.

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
  chosen: string;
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

const outSummary = (evs: TrackEvent[], own: boolean) => {
  const o = evs.find((e) => e.kind === 'out');
  const phase = ['breakout', 'mid game', 'close-out'];
  // Steps are each player's own, and two scouts can count them differently: only the part of the point can disagree.
  return o ? `Out in ${phase[o.phase]}${own ? '' : `, moment ${o.beat}`}` : 'Not marked out';
};

export function combine(copies: Match[]): Combined {
  const sorted = [...copies].sort((a, b) => Number(!!a.imported) - Number(!!b.imported) || a.createdAt - b.createdAt);
  const base = sorted[0];
  if (sorted.length === 1) return { key: base.key, match: base, copies: sorted, conflicts: [] };
  const all = sorted.map((c) => align(base, c));
  const picks = { ...(base.picks ?? {}) };
  for (const c of all) Object.assign(picks, c.picks ?? {}, base.picks ?? {});
  const slots = pointSlots(all);
  const conflicts: Conflict[] = [];
  const points: Point[] = [];

  for (let i = 0; i < slots.length; i++) {
    // Each copy's own point for this slot.
    const at = new Map<Match, Point>();
    all.forEach((c, k) => slots[i][k] >= 0 && at.set(c, c.points[slots[i][k]]));
    const pt = (c: Match) => at.get(c)!;
    const have = all.filter((c) => at.has(c));
    if (!have.length) continue;
    // One scout's steps and another's team moments: the moments become each player's own order too.
    const own = have.some((c) => isOwn(pt(c)));
    if (own)
      for (const c of have) {
        const p = toOwn(pt(c));
        // A copy whose clock was touched has no times to add; which copy that was can't be told once they're one.
        at.set(c, p.cut ? untimed(p) : p);
      }
    // Point result and players: the first copy that finished the point.
    const head = have.find((c) => pt(c).done) ?? have[0];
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
    (['A', 'B'] as TeamKey[]).forEach((T) => {
      const owner = have.find((c) => c.watching === T) ?? have.find((c) => c.watching === 'both') ?? have[0];
      const players = new Set<string>(lineup(merged, T));
      for (const c of have) for (const e of pt(c).events) if (e.team === T) players.add(e.player);
      for (const P of players) {
        const withEv = have.filter((c) => pt(c).events.some((e) => e.team === T && e.player === P) || pt(c).steps?.[`${T}:${P}`]?.length);
        if (!withEv.length) continue;
        const evsOf = (c: Match) => pt(c).events.filter((e) => e.team === T && e.player === P);
        const id = `${i}:${T}:${P}`;
        let chosen = picks[id] && withEv.some((c) => c.id === picks[id]) ? picks[id] : withEv.includes(owner) ? owner.id : withEv[0].id;
        if (withEv.length > 1) {
          const sums = withEv.map((c) => outSummary(evsOf(c), own));
          if (new Set(sums).size > 1) {
            conflicts.push({
              id,
              pointIndex: i,
              team: T,
              player: P,
              options: withEv.map((c, k) => ({ copyId: c.id, staffName: c.staffName || 'Someone', summary: sums[k] })),
              chosen,
            });
          }
        } else chosen = withEv[0].id;
        const src = have.find((c) => c.id === chosen)!;
        merged.events.push(...evsOf(src).map((e) => ({ ...e })));
        steps[`${T}:${P}`] = pt(src).steps?.[`${T}:${P}`] ?? [];
        from[`${T}:${P}`] = src.id;
      }
    });
    if (own) {
      merged.steps = steps;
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
      for (const c of have) {
        const o = pt(c).events.find((x) => x.kind === 'out' && x.team === e.team && x.player === e.player && x.by);
        if (o) {
          e.by = o.by;
          break;
        }
      }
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

export function combineAll(matches: Match[]): Combined[] {
  const g = new Map<string, Match[]>();
  for (const m of matches) g.set(m.key, [...(g.get(m.key) ?? []), m]);
  return [...g.values()].map(combine).sort((a, b) => b.match.createdAt - a.match.createdAt);
}
