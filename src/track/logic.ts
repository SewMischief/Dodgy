import { FIELD_LENGTH, FIELD_WIDTH, type Layout } from '../lib/types';
import { newId } from '../lib/store';
import { looking, moveOf } from './breakoutPlay';
import { type Shot, shotFrom, spot } from './runs';
import { isOwn, playedOf } from './ownSteps';
import { startSpot } from './startSpot';
import { unknownCount, withUnknowns } from './unknown';
import type { Split } from './iconShape';
import type { Breakout, Match, Phase, Point, Side, TeamKey, TrackEvent } from './types';

export const other = (t: TeamKey): TeamKey => (t === 'A' ? 'B' : 'A');
export const flipSide = (s: Side): Side => (s === 'left' ? 'right' : 'left');
export const mirrorX = (x: number) => FIELD_LENGTH - x;

/** Color-blind safe team colors (blue and orange). */
export const TEAM_COLOR: Record<TeamKey, string> = { A: '#3a9dff', B: '#ffa41b' };
export const TEAM_COLOR_HC: Record<TeamKey, string> = { A: '#00b3ff', B: '#ffd400' };

export const order = (phase: Phase, beat: number) => phase * 1000 + beat;
export const evOrder = (e: Pick<TrackEvent, 'phase' | 'beat'>) => order(e.phase, e.beat);

const scored = (p: Point) => p.winner === 'A' || p.winner === 'B';
/** Where team A starts the point after this one (rule 9.3.11): teams change ends after a scored point. A no point does not change it. */
const nextSide = (p: Point): Side => (scored(p) ? flipSide(p.sideA) : p.sideA);

const OTHER_LANE: Partial<Record<Split, Split>> = { '80L': '80R', '80R': '80L', '60L': '60R', '60R': '60L' };

/**
 * The same point with the teams on each other's ends. What was logged goes along, mirrored across the 50, when it was
 * drawn from the ends shown then. Spots already on the right end (most players' first move is on the other half) stay.
 */
export function otherEnds(p: Point): Point {
  const first = new Map<string, boolean>();
  for (const e of sortEvents(p.events)) {
    const k = pkey(e.team, e.player);
    if (e.kind === 'move' && !first.has(k)) first.set(k, e.x < FIELD_LENGTH / 2 === (teamSide(p, e.team) === 'left'));
  }
  const own = [...first.values()].filter(Boolean).length;
  const flipped = { ...p, sideA: flipSide(p.sideA) };
  // With steps of their own, every run starts from the box on their side, however far it goes.
  if (!isOwn(p) && own * 2 < first.size) return flipped;
  return {
    ...flipped,
    events: p.events.map((e) => ({
      ...e,
      x: mirrorX(e.x),
      ...(e.path && { path: e.path.map((v, i) => (i % 2 ? v : mirrorX(v))) }),
      ...(e.tx !== undefined && { tx: mirrorX(e.tx) }),
      ...(e.split && { split: OTHER_LANE[e.split] ?? e.split }),
      ...(e.shot?.way && e.shot.way !== 'S' && { shot: { ...e.shot, way: e.shot.way === 'L' ? ('R' as const) : ('L' as const) } }),
    })),
  };
}

/** Teams start on the other ends from point i on: each later point follows from the one before it. */
export function switchEnds(m: Match, i: number): Match {
  return { ...m, ...(i === 0 && { pitA: flipSide(m.pitA) }), points: m.points.map((p, k) => (k < i ? p : otherEnds(p))) };
}

/**
 * Sets a point's result. If that changes whether anyone scored, the points after it start from the other ends, up to
 * the first that didn't follow from the one before it: someone set that one by hand, so it and the rest stay.
 */
export function setResult(m: Match, i: number, result: Partial<Point>): Match {
  const was = m.points[i];
  const now = { ...was, ...result };
  let following = scored(was) !== scored(now);
  const points = m.points.map((p, k) => {
    if (k === i) return now;
    if (k < i) return p;
    following &&= p.sideA === nextSide(m.points[k - 1]);
    return following ? otherEnds(p) : p;
  });
  return { ...m, points };
}

export function score(m: Match, upTo = m.points.length): { A: number; B: number } {
  let A = 0;
  let B = 0;
  for (let k = 0; k < upTo && k < m.points.length; k++) {
    const w = m.points[k].winner;
    if (w === 'A') A++;
    if (w === 'B') B++;
  }
  return { A, B };
}

export function teamSide(p: Point, team: TeamKey): Side {
  return team === 'A' ? p.sideA : flipSide(p.sideA);
}

export function lineup(p: Point, team: TeamKey): string[] {
  return team === 'A' ? p.lineupA : p.lineupB;
}

export interface PlayerState {
  team: TeamKey;
  player: string;
  x: number;
  y: number;
  alive: boolean;
  /** Where they were when marked out (or penalized). */
  outEvent?: TrackEvent;
  lastMove?: TrackEvent;
  /** Aim lines logged in this exact beat. */
  aims: TrackEvent[];
  /** Which way they face (radians), from their last aim since they last moved. Unset = not known. */
  face?: number;
  /** Split between two lanes, until they move. */
  split?: Split;
  penalties: TrackEvent[];
}

export const pkey = (team: TeamKey, player: string) => `${team}:${player}`;

/** Where everyone is at the end of the given beat (or before it, when exclusive). With steps of their own: after everyone's last. */
export function stateAt(p: Point, phase: Phase, beat: number, exclusive = false): Map<string, PlayerState> {
  const limit = order(phase, beat);
  const out = new Map<string, PlayerState>();
  (['A', 'B'] as TeamKey[]).forEach((team) => {
    const ids = lineup(p, team);
    const side = teamSide(p, team);
    ids.forEach((id, i) => {
      const [x, y] = startSpot(side, i, ids.length, p);
      out.set(pkey(team, id), { team, player: id, x, y, alive: true, aims: [], penalties: [] });
    });
  });
  // A player's own steps go by their number: close-out can be marked, and taken back, around any of them.
  const own = isOwn(p);
  const evs = own ? [...p.events].sort((a, b) => a.beat - b.beat) : sortEvents(p.events);
  for (const e of evs) {
    const o = own ? -Infinity : evOrder(e);
    if (exclusive ? o >= limit : o > limit) break;
    const s = out.get(pkey(e.team, e.player));
    if (!s) continue;
    if (e.kind === 'move') {
      s.x = e.x;
      s.y = e.y;
      s.lastMove = e;
      s.face = undefined;
      s.split = undefined;
    } else if (e.kind === 'cover') {
      s.split = e.split;
    } else if (e.kind === 'out') {
      s.alive = false;
      s.outEvent = e;
      s.x = e.x;
      s.y = e.y;
    } else if (e.kind === 'aim') {
      if (e.tx !== undefined && e.ty !== undefined) s.face = Math.atan2(e.ty - e.y, e.tx - e.x);
      if (o === limit) s.aims.push(e);
    } else if (e.kind === 'penalty') {
      s.penalties.push(e);
    }
  }
  return out;
}

export function sortEvents(evs: TrackEvent[]): TrackEvent[] {
  // Stable sort keeps the order things were entered within a beat.
  return evs.map((e, i) => [e, i] as const).sort((a, b) => evOrder(a[0]) - evOrder(b[0]) || a[1] - b[1]).map(([e]) => e);
}

/** Every beat in play order, including empty ones the coach stepped through. */
export function beatList(p: Point): Array<{ phase: Phase; beat: number }> {
  const max: [number, number, number] = [...p.beats] as [number, number, number];
  for (const e of p.events) max[e.phase] = Math.max(max[e.phase], e.beat);
  const out: Array<{ phase: Phase; beat: number }> = [];
  ([0, 1, 2] as Phase[]).forEach((ph) => {
    for (let b = 1; b <= max[ph]; b++) out.push({ phase: ph, beat: b });
  });
  return out;
}

export function newPoint(m: Match, prev?: Point): Point {
  const last = m.points.at(-1);
  return {
    id: newId(),
    sideA: last ? nextSide(last) : m.pitA,
    lineupA: prev ? sameAgain(m, 'A', prev.lineupA) : [],
    lineupB: prev ? sameAgain(m, 'B', prev.lineupB) : [],
    events: [],
    beats: [1, 0, 0],
    ...(last?.startBoxes && { startBoxes: last.startBoxes }),
  };
}

/** A match opened on its layout: points nobody has scouted yet begin at that layout's start boxes. */
export function atBoxes(m: Match, layout?: Pick<Layout, 'startBoxes'> | null): Match {
  const want = layout?.startBoxes;
  if (!m.points.some((p) => !p.events.length && (want || p.startBoxes))) return m;
  return { ...m, points: m.points.map((p) => (p.events.length ? p : { ...p, startBoxes: want })) };
}

/**
 * The same players for the next point. After a point a team started short, that's the five from before it. When someone
 * else came on, or nobody saw the ones before, who makes it five isn't known, so they're a "?" until the scout says.
 */
function sameAgain(m: Match, k: TeamKey, ids: string[]): string[] {
  const short = (p: Point) => (k === 'A' ? p.shortA : p.shortB) ?? 0;
  const last = m.points.at(-1);
  if (!last || !short(last) || ids.join() !== lineup(last, k).join()) return [...ids];
  const before = [...m.points].reverse().find((p) => !short(p));
  const five = before ? lineup(before, k) : [];
  return five.length > ids.length && ids.every((x) => five.includes(x)) ? [...five] : withUnknowns(ids, unknownCount(ids) + short(last));
}

/**
 * Turn a saved breakout (drawn for the left side) into events for five players: their first step each, which is the
 * breakout. What they do after that is up to them, and for the scout to see.
 */
export function breakoutEvents(b: Breakout, team: TeamKey, side: Side, players: string[], staff?: string): TrackEvent[] {
  const fx = (x: number) => (side === 'left' ? x : mirrorX(x));
  const evs: TrackEvent[] = [];
  b.slots.forEach((slot, i) => {
    const player = players[i];
    if (!player) return;
    const first = Math.min(...slot.steps.map((s) => s.beat));
    for (const q of slot.steps) {
      if (q.beat !== first) continue;
      const s = { ...q, beat: 1 };
      if (s.path || s.shots || s.fire || s.burst) {
        evs.push(...drawnEvents(b, i, first, fx).map((e) => ({ id: newId(), phase: 0 as const, beat: s.beat, team, player, staff, fromBreakout: b.id, ...e })));
        continue;
      }
      evs.push({ id: newId(), phase: 0, beat: s.beat, kind: 'move', team, player, x: fx(s.x), y: s.y, shooting: s.shooting, staff, fromBreakout: b.id });
      if (s.tx !== undefined && s.ty !== undefined) {
        evs.push({ id: newId(), phase: 0, beat: s.beat, kind: 'aim', team, player, x: fx(s.x), y: s.y, tx: fx(s.tx), ty: s.ty, staff, fromBreakout: b.id });
      }
    }
  });
  return evs;
}

/** A drawn step in the order it happens: shots from before the run (a delay), the run, then the rest. Only a run is a move. */
function drawnEvents(b: Breakout, slot: number, beat: number, fx: (x: number) => number): Array<Pick<TrackEvent, 'kind' | 'x' | 'y' | 'tx' | 'ty' | 'path' | 'shooting' | 'shot'>> {
  const m = moveOf(b, slot, beat);
  const s = b.slots[slot].steps.find((q) => q.beat === beat)!;
  const shots = [...m.shots].sort((p, q) => p.a - q.a);
  const aim = (q: Shot) => {
    const [x, y] = shotFrom(m, q, [s.x, s.y]);
    return { kind: 'aim' as const, x: fx(x), y, tx: fx(q.tx), ty: q.ty, shot: { a: q.a, b: q.b, ...(q.still && { still: true }) } };
  };
  const looks = looking(s) ? [{ kind: 'aim' as const, x: fx(s.x), y: s.y, tx: fx(s.tx), ty: s.ty }] : [];
  if (!m.path.length) return [...shots.map(aim), ...looks];
  const delay = shots.filter((q) => q.still && !q.a);
  const [x, y] = spot(m.path, 1);
  const run = { kind: 'move' as const, x: fx(x), y, path: m.path.flatMap((p) => [fx(p[0]), p[1]]), shooting: s.shooting || shots.some((q) => !q.still) || undefined };
  return [...delay.map(aim), run, ...shots.filter((q) => !delay.includes(q)).map(aim), ...looks];
}

/** Our team. Breakouts with no team are ours (Goldy, Dec 11). */
export const UPRISING = 'Seattle Uprising';
const tnorm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
export const breakoutTeam = (b: Breakout) => b.team?.trim() || UPRISING;
export const sameTeam = (a?: string, b?: string) => !!a && !!b && tnorm(a) === tnorm(b);
export const isUprising = (name?: string) => !!name && /seattle\s+uprising/i.test(name);

/**
 * One point's breakout for one team, saved as that team's breakout: each player's breakout-phase moves and aims,
 * drawn as if they started on the left. Null when nobody on that team moved in the breakout phase.
 */
export function breakoutFromPoint(p: Point, team: TeamKey, teamName: string, layoutId: string, name: string): Breakout | null {
  const side = teamSide(p, team);
  const fx = (x: number) => (side === 'left' ? x : mirrorX(x));
  if (isOwn(p)) {
    // Their first run, as drawn. Shots are left out: Scout knows which way they went, and a breakout has to say where to.
    const drawn = playedOf(p, false).slots.slice(team === 'A' ? 0 : p.lineupA.length, team === 'A' ? p.lineupA.length : undefined);
    const own = drawn.map((s, i) => ({
      label: `Player ${i + 1}`,
      steps: s.steps.filter((q) => q.beat === 1).map((q) => ({
        ...q,
        x: fx(q.x),
        ...(q.path && { path: q.path.map((v, k) => (k % 2 ? v : fx(v))) }),
        ...(q.tx !== undefined && { tx: fx(q.tx) }),
      })),
    }));
    return own.some((s) => s.steps.length) ? { id: newId(), layoutId, name, team: teamName, slots: own, own: true, updatedAt: Date.now() } : null;
  }
  const slots: Breakout['slots'] = [];
  for (const pid of lineup(p, team)) {
    const evs = p.events.filter((e) => e.team === team && e.player === pid && e.phase === 0 && (e.kind === 'move' || e.kind === 'aim')).sort((a, b) => a.beat - b.beat);
    const steps: Breakout['slots'][number]['steps'] = [];
    for (const e of evs) {
      if (e.x === undefined || e.y === undefined) continue;
      const last = steps[steps.length - 1];
      if (e.kind === 'move') {
        const step = { beat: e.beat, x: fx(e.x), y: e.y, shooting: e.shooting };
        // They shot or looked before they ran (a delay): still one step, and it ends where the run does.
        if (last?.beat === e.beat) Object.assign(last, step);
        else steps.push(step);
      } else if (e.tx !== undefined && e.ty !== undefined) {
        if (last && last.beat === e.beat) Object.assign(last, { tx: fx(e.tx), ty: e.ty });
        else steps.push({ beat: e.beat, x: fx(e.x), y: e.y, tx: fx(e.tx), ty: e.ty });
      }
    }
    slots.push({ label: `Player ${slots.length + 1}`, steps });
  }
  if (!slots.some((s) => s.steps.length)) return null;
  return { id: newId(), layoutId, name, team: teamName, slots, updatedAt: Date.now() };
}

export function dist(ax: number, ay: number, bx: number, by: number) {
  return Math.hypot(ax - bx, ay - by);
}

/** Positions normalised as if the team started on the left, so both ends can be added up. */
export function normX(x: number, side: Side) {
  return side === 'left' ? x : mirrorX(x);
}

export { matchKey } from './keys';
