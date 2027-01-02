// Scout without team moments (Goldy, Dec 27): each player has steps of their own. Set saves one step for one player.
// - The first step is the breakout. Everyone runs it at once, so it has no time.
// - Each later Set saves when it was tapped. That's when the scout tapped, not when it happened, so two things tapped
//   less than NEAR apart have no known order. Neither does anything scouted from video, or by two different scouts.
// - Nothing may read an order out of the way actions are stored: ask orderOf(). A player's own steps are in order.
// Pure, so it's tested on its own.
import { type Played, type Step, moveOf, spotAfter, stepLasts, withMove } from './breakoutPlay.ts';
import { SWIPE, type Move, type Pt, type Shot, type Way, gap, shotFrom } from './runs.ts';
import { SPREAD } from './iconShape.ts';
import { startSpot } from './startSpot.ts';
import type { Match, Phase, Point, Side, TeamKey, TrackEvent } from './types';
import { LONGEST } from './pointMatch.ts';
import { type GameClock, clockLength, clockMs } from './watch.ts';

/** Two taps closer than this (ms) don't say which happened first. */
export const NEAR = 5000;
/** An out tapped this long (ms) into a point isn't taken for a breakout one. */
const BREAK_OVER = 30000;
/** Nor this long in, for someone whose breakout is already Set. */
const RUN_OVER = 15000;

export type Own = Point & { steps: NonNullable<Point['steps']> };
/** Whether players have steps of their own in this point. Points from before v3.89 have team moments instead. */
export const isOwn = (p: Point | undefined): p is Own => !!p?.steps;

export interface Who {
  team: TeamKey;
  player: string;
}
const keyOf = (w: Who) => `${w.team}:${w.player}`;
const mine = (w: Who) => (e: TrackEvent) => e.team === w.team && e.player === w.player;
/** What happened, with each player out once: in older games, a penalty on someone already out put them out a second time. */
export function outOnce(events: TrackEvent[]): TrackEvent[] {
  const gone = new Set<string>();
  return events.filter((e) => e.kind !== 'out' || (!gone.has(keyOf(e)) && gone.add(keyOf(e))));
}
const sideOf = (p: Point, t: TeamKey): Side => (t === 'A' ? p.sideA : p.sideA === 'left' ? 'right' : 'left');

/** Everyone on the field, team A first. A player's place in this list is their slot in playedOf(). */
export const onField = (p: Point): Who[] => [...p.lineupA.map((player): Who => ({ team: 'A', player })), ...p.lineupB.map((player): Who => ({ team: 'B', player }))];
/** Which way a player's team shoots. */
export const facing = (p: Point, w: Who): 1 | -1 => (sideOf(p, w.team) === 'left' ? 1 : -1);

/** How many steps a player has Set, and the one they're on now. */
export const stepsSet = (p: Own, w: Who) => p.steps[keyOf(w)]?.length ?? 0;
export const stepNow = (p: Own, w: Who) => stepsSet(p, w) + 1;
/** The part of the point a step is in: the breakout, then mid game, or the close-out once the scout says it began. */
export const phaseOf = (p: Point, step: number): Phase => (step < 2 ? 0 : p.beats[2] ? 2 : 1);

// ---- Times ----
/** Ms since the point began, by the game clock. Undefined from video, or when the clock wasn't running at the start. */
export function sinceStart(p: Point, clock: GameClock | undefined, now: number): number | undefined {
  const start = p.clock?.['0:1'];
  if (p.film || !clock || start === undefined) return undefined;
  const t = Math.round(clockMs(clock, now) - start);
  return t >= 0 ? t : undefined;
}
/**
 * The time to save for something tapped now. After the clock was moved back, it's before things already saved: that may
 * be a rewind, or the clock being put right, and nobody can tell which. So it isn't known until the clock catches up.
 */
export function savedTime(p: Own, t: number | undefined): number | null {
  if (t === undefined || p.film || p.cut) return null;
  const last = Math.max(0, ...Object.values(p.steps).flatMap((l) => l.map((x) => x ?? 0)), ...p.events.map((e) => e.t ?? 0));
  return t < last ? null : t;
}
/** Something with a time: whose copy it's from matters, because two scouts' taps can't be put in one order. */
export interface Tapped {
  t: number | null | undefined;
  from?: string;
}
/** A clock that was stopped or moved during the point makes any two of its times look further apart, or closer, than they were. */
export const timeOf = (p: Point, e: TrackEvent): number | null | undefined => (p.cut ? undefined : e.kind === 'move' || e.kind === 'aim' ? p.steps?.[keyOf(e)]?.[e.beat - 1] : e.t);
export const outTap = (p: Point, e: TrackEvent): Tapped => ({ t: timeOf(p, e), from: p.from?.[keyOf(e)] });
export const stepTap = (p: Own, w: Who, step: number): Tapped => ({ t: p.cut ? undefined : p.steps[keyOf(w)]?.[step - 1], from: p.from?.[keyOf(w)] });
/** Which came first: under 0 = a, over 0 = b. Undefined = not known, and nothing may guess. */
export function orderOf(a: Tapped, b: Tapped): number | undefined {
  if (typeof a.t !== 'number' || typeof b.t !== 'number' || a.from !== b.from) return undefined;
  return Math.abs(a.t - b.t) < NEAR ? undefined : a.t - b.t;
}

// ---- Which way they shoot ----
// A shot is straight, or around the left or right of their bunker (Goldy, Dec 28). Where it was aimed isn't logged.
/** The player's own left or right, from up or down on a field lying across the screen. */
const sideTo = (dir: 1 | -1, up: boolean): Way => (up === dir > 0 ? 'L' : 'R');
/** What a swipe on Shoot (pixels) means: toward the side on the screen, or level, or no swipe at all, for straight. */
export function swiped(dir: 1 | -1, dx: number, dy: number): Way {
  return Math.hypot(dx, dy) < SWIPE || Math.abs(dy) <= Math.abs(dx) * 0.3 ? 'S' : sideTo(dir, dy < 0);
}
/** Which way a line from one spot to another goes, for someone facing `dir`. */
export function wayTo(from: Pt, to: Pt, dir: 1 | -1): Way {
  const [ahead, down] = [(to[0] - from[0]) * dir, to[1] - from[1]];
  return Math.abs(Math.atan2(down, ahead)) < (SPREAD * Math.PI) / 360 || !down ? 'S' : sideTo(dir, down < 0);
}
/** The far end of the short mark that shows it. */
export function markEnd(from: Pt, way: Way, dir: 1 | -1, long: number): Pt {
  const a = way === 'S' ? 0 : (SPREAD * Math.PI) / 180;
  return [from[0] + dir * long * Math.cos(a), from[1] + (sideTo(dir, true) === way ? -1 : 1) * long * Math.sin(a)];
}
/** A step's move, with each shot's mark where it's drawn. */
export const marked = (m: Move, start: Pt, dir: 1 | -1, long: number): Move => ({
  ...m,
  shots: m.shots.map((s) => {
    const from = shotFrom(m, s, start);
    const [tx, ty] = markEnd(from, s.way ?? 'S', dir, long);
    return { ...s, tx, ty };
  }),
});
/** A plan's breakout, as something seen: its shots keep only which way they go, and a plain aim isn't a sighting. */
export const fromPlan = (p: Point, evs: TrackEvent[]): TrackEvent[] =>
  evs.flatMap((e) => {
    if (e.kind !== 'aim') return [e];
    if (!e.shot || e.tx === undefined || e.ty === undefined) return [];
    const { tx, ty, ...rest } = e;
    return [{ ...rest, shot: { ...e.shot, way: wayTo([e.x, e.y], [tx, ty], facing(p, e)) } }];
  });

// ---- Steps as runs and shots ----
const pairs = (f: number[]): Pt[] => Array.from({ length: f.length >> 1 }, (_, i) => [f[i * 2], f[i * 2 + 1]]);

/** One step, read from what was logged in it. */
function stepOf(evs: TrackEvent[], beat: number, start: Pt, withShots: boolean): Step | undefined {
  const runs = evs.filter((e) => e.kind === 'move');
  let at = start;
  const path: Pt[] = [];
  for (const e of runs) {
    const drawn = e.path && e.path.length > 3 ? pairs(e.path) : [at, [e.x, e.y] as Pt];
    path.push(...(path.length ? drawn.slice(1) : drawn));
    at = [e.x, e.y];
  }
  const shots: Shot[] = [];
  let look: Pt | undefined;
  for (const e of evs) {
    if (e.kind !== 'aim') continue;
    if (!e.shot) {
      if (e.tx !== undefined && e.ty !== undefined) look = [e.tx, e.ty];
      continue;
    }
    // No target is known, so none is made up: the screen draws a short mark from the spot itself.
    if (withShots) shots.push({ way: 'S', ...e.shot, tx: e.x, ty: e.y });
  }
  if (!runs.length && !shots.length && !look) return undefined;
  return {
    beat, x: at[0], y: at[1],
    ...(path.length > 1 && { path: path.flat() }),
    ...(shots.length && { shots }),
    ...(look && { tx: look[0], ty: look[1] }),
    ...(runs.some((e) => e.shooting) && !shots.length && { shooting: true }),
  };
}

/** The point as Breakouts draws one: a slot for everyone on the field, each with their own steps. */
export function playedOf(p: Own, withShots = true): Played {
  const men = onField(p);
  const starts = men.map(({ team }, i) => (team === 'A' ? startSpot(p.sideA, i, p.lineupA.length, p) : startSpot(sideOf(p, 'B'), i - p.lineupA.length, p.lineupB.length, p)));
  const slots = men.map((w, i) => {
    const by = new Map<number, TrackEvent[]>();
    for (const e of p.events) if (mine(w)(e)) by.set(e.beat, [...(by.get(e.beat) ?? []), e]);
    let at: Pt = starts[i];
    const steps = [...by.keys()].sort((a, b) => a - b).flatMap((beat) => {
      const s = stepOf(by.get(beat)!, beat, at, withShots);
      if (s) at = [s.x, s.y];
      return s ? [s] : [];
    });
    return { label: w.player, steps };
  });
  return { id: p.id, layoutId: '', name: '', own: true, updatedAt: 0, slots, starts };
}

const near = (a: Pt, b: Pt) => gap(a, b) < 0.06;

/** Saves what a player does in one of their steps. Their later steps stay joined to it, as in Breakouts. */
export function putMove(p: Own, w: Who, step: number, m: Move, newId: () => string, { look = true, staff }: { look?: boolean; staff?: string } = {}): Own {
  const slot = onField(p).findIndex((x) => x.team === w.team && x.player === w.player);
  if (slot < 0) return p;
  const was = playedOf(p);
  const now = withMove(was, slot, step, m, look);
  const old = new Map(was.slots[slot].steps.map((s) => [s.beat, s]));
  const changed = new Set([step, ...now.slots[slot].steps.filter((s) => old.get(s.beat) !== s).map((s) => s.beat)]);
  const is = mine(w);
  /** The part of each step this rewrites. An aim with no shot in it (from a saved breakout) isn't redrawn here. */
  const drawn = (e: TrackEvent) => is(e) && changed.has(e.beat) && (e.kind === 'move' || (e.kind === 'aim' && (!!e.shot || (!look && e.beat === step))));
  const kept = p.events.filter((e) => !drawn(e)).map((e) => {
    // An out, penalty, or note stays with the player when where they stood is put right.
    if (!is(e) || e.beat < step || e.spotUnknown || !near([e.x, e.y], spotAfter(was, slot, e.beat))) return e;
    const [x, y] = spotAfter(now, slot, e.beat);
    return near([x, y], [e.x, e.y]) ? e : { ...e, x, y };
  });
  const made: TrackEvent[] = [];
  for (const beat of [...changed].sort((a, b) => a - b)) {
    const s = now.slots[slot].steps.find((x) => x.beat === beat);
    if (!s) continue;
    const before = p.events.find((e) => is(e) && e.beat === beat && (e.kind === 'move' || e.kind === 'aim'));
    const base = { phase: before?.phase ?? phaseOf(p, beat), beat, team: w.team, player: w.player, ...(staff && { staff }) };
    const move = moveOf(now, slot, beat);
    const start = spotAfter(now, slot, beat - 1);
    const aim = (q: Shot): TrackEvent => {
      const [x, y] = shotFrom(move, q, start);
      return { ...base, id: newId(), kind: 'aim', x, y, shot: { a: q.a, b: q.b, ...(q.still && { still: true }), way: q.way ?? 'S' } };
    };
    const shots = [...move.shots].sort((a, b) => a.a - b.a);
    const delay = move.path.length ? shots.filter((q) => q.still && !q.a) : [];
    made.push(...delay.map(aim));
    if (move.path.length) made.push({ ...base, id: p.events.find((e) => is(e) && e.beat === beat && e.kind === 'move')?.id ?? newId(), kind: 'move', x: s.x, y: s.y, path: move.path.flat(), ...((s.shooting || shots.some((q) => !q.still)) && { shooting: true }) });
    made.push(...shots.filter((q) => !delay.includes(q)).map(aim));
  }
  // What was drawn goes before the out that ended it.
  const i = kept.findIndex((e) => is(e) && e.kind === 'out');
  return { ...p, events: i < 0 ? [...kept, ...made] : [...kept.slice(0, i), ...made, ...kept.slice(i)] };
}

/** Whether a player ran, shot, or aimed in a step. */
export const didIn = (p: Point, w: Who, step: number) => p.events.some((e) => mine(w)(e) && e.beat === step && (e.kind === 'move' || e.kind === 'aim'));

/** Set: this player's step is saved, and they're ready for their next one. The breakout has no time of its own. */
export function setStep(p: Own, w: Who, t: number | undefined): Own {
  const done = p.steps[keyOf(w)] ?? [];
  return { ...p, steps: { ...p.steps, [keyOf(w)]: [...done, done.length ? savedTime(p, t) : null] } };
}

/**
 * Which step, and part of the point, something tapped now belongs to. An out is a breakout one until the point is
 * clearly past it: just after a player's first Set too, since people get shot off the break all the time (Goldy, Dec
 * 28). The scout can change it on the sheet that opens.
 */
export function nowIn(p: Own, w: Who, t: number | undefined): { phase: Phase; beat: number; t?: number } {
  const now = stepNow(p, w);
  const quick = now === 2 && !didIn(p, w, 2) && !p.film && t !== undefined && t <= RUN_OVER;
  const past = (now > 1 && !quick) || Object.values(p.steps).some((l) => l.length > 1) || (t ?? 0) > BREAK_OVER;
  const beat = past ? now : 1;
  const time = savedTime(p, t);
  return { phase: past ? phaseOf(p, 2) : 0, beat, ...(time !== null && { t: time }) };
}

const ranIn = (p: Point, w: Who, step: number) => p.events.some((e) => e.kind === 'move' && e.beat === step && mine(w)(e));
/**
 * Where an out puts a player. A run that isn't Set, or a breakout nobody drew, doesn't say where they were hit, so that
 * isn't known until the scout says they made it to the end. Set says they got there.
 */
export function hitAt(p: Own, w: Who, at: { phase: Phase; beat: number }): Pick<TrackEvent, 'x' | 'y' | 'spotUnknown'> {
  const [x, y] = standing(p, w);
  const known = at.beat > 1 ? !ranIn(p, w, at.beat) : ranIn(p, w, 1) && (at.phase > 0 || stepsSet(p, w) > 0);
  return { x, y, spotUnknown: known ? undefined : true };
}
/** Whether an out came during a run, so the scout can say if they made it to the end. */
export const hitRunning = (p: Own, e: TrackEvent) => ranIn(p, e, e.beat) && (e.phase === 0 || (e.beat > 1 && stepsSet(p, e) < e.beat));
/** The step whose run a player isn't known to have finished, because they were hit in it. */
export function cutShort(p: Own, w: Who): number | undefined {
  const e = p.events.find((q) => q.kind === 'out' && mine(w)(q));
  return e?.spotUnknown && ranIn(p, w, e.beat) ? e.beat : undefined;
}
/** Where a player ran off the break. `short` = hit on the way, so nobody can say they got there. */
export function brokeTo(p: Point, w: Who): { run: TrackEvent; short: boolean } | undefined {
  const run = p.events.filter((e) => e.kind === 'move' && e.phase === 0 && mine(w)(e)).sort((a, b) => a.beat - b.beat).at(0);
  return run && { run, short: isOwn(p) && cutShort(p, w) === 1 };
}

/** Without its times, when they can't be trusted. */
export const untimed = (p: Own): Own => ({ ...p, steps: Object.fromEntries(Object.entries(p.steps).map(([k, l]) => [k, l.map(() => null)])), events: p.events.map(({ t: _, ...e }) => e) });

/** This point is from video after all: the times saved so far can't be trusted. */
export function asFilm(p: Own): Own {
  return {
    ...untimed(p),
    film: true,
    clock: undefined,
    began: undefined,
    ended: undefined,
    stopped: undefined,
    // Watched from partway, or until partway: with no times, that says nothing.
    watch: p.watch?.filter((s) => !s.from && s.until === undefined),
  };
}

/** One logged thing taken back. A run or a shot is part of a drawn step, so the rest of the step, and what comes after, stays joined. */
export function dropEvent(p: Own, id: string, newId: () => string): Own {
  const e = p.events.find((q) => q.id === id);
  const slot = e ? onField(p).findIndex((w) => w.team === e.team && w.player === e.player) : -1;
  if (!e || slot < 0 || (e.kind !== 'move' && !e.shot)) return { ...p, events: p.events.filter((q) => q.id !== id) };
  const m = moveOf(playedOf(p), slot, e.beat);
  if (e.kind === 'move') return putMove(p, e, e.beat, { path: [], shots: m.shots.filter((s) => s.still).map((s) => ({ ...s, a: 0, b: 0 })) }, newId, { staff: e.staff });
  const n = p.events.filter((q) => mine(e)(q) && q.beat === e.beat && q.shot).findIndex((q) => q.id === id);
  return putMove(p, e, e.beat, { ...m, shots: m.shots.filter((_, k) => k !== n) }, newId, { staff: e.staff });
}

/** Where a player is now: the end of the last step they did something in. */
const standing = (p: Own, w: Who): Pt => {
  const slot = onField(p).findIndex((x) => x.team === w.team && x.player === w.player);
  return spotAfter(playedOf(p), slot, 1e6);
};

/**
 * What a talk added, sorted onto each player's own steps. planCalls works in moments, which say nothing here: only the
 * order a player's own calls came in is kept. Each spoken run is a whole step, so it's Set with the time of the talk.
 * `live` = said as it happened; else someone telling about it later, who says which part of the point they mean.
 */
export function fromTalk(p: Own, evs: TrackEvent[], live: boolean, t?: number): Own {
  let q = p;
  for (const e of evs) {
    const w = { team: e.team, player: e.player };
    // Told as later than the breakout, with no breakout Set: that part wasn't logged.
    if (!live && e.phase > 0 && !stepsSet(q, w)) q = setStep(q, w, undefined);
    if (!live && e.phase === 2) q = { ...q, beats: [q.beats[0], q.beats[1], 1] };
    if (e.kind === 'move') {
      if (didIn(q, w, stepNow(q, w))) q = setStep(q, w, undefined);
      const beat = stepNow(q, w);
      q = { ...q, events: [...q.events, { ...e, phase: phaseOf(q, beat), beat, path: [...standing(q, w), e.x, e.y] }] };
      q = setStep(q, w, live ? t : undefined);
      continue;
    }
    const at = nowIn(q, w, live ? t : undefined);
    if (!live && e.phase === 0 && stepsSet(q, w) < 2) Object.assign(at, { phase: 0, beat: 1 });
    const [x, y] = standing(q, w);
    q = { ...q, events: [...q.events, { ...e, x, y, ...at, ...(e.kind === 'out' && hitAt(q, w, at)) }] };
  }
  return q;
}

/** A saved run that ends somewhere else after all ("snake 2, not snake 1"). Their later steps stay joined to it. */
export function endAt(p: Own, id: string, [x, y]: Pt, newId: () => string): Own {
  const e = p.events.find((q) => q.id === id);
  const slot = e ? onField(p).findIndex((w) => w.team === e.team && w.player === e.player) : -1;
  if (!e || slot < 0) return p;
  const b = playedOf(p);
  const m = moveOf(b, slot, e.beat);
  return putMove(p, e, e.beat, { ...m, path: [m.path[0] ?? spotAfter(b, slot, e.beat - 1), [x, y]] }, newId, { staff: e.staff });
}

/**
 * A point with team moments, as steps of each player's own, to combine it with one that has them. Only each player's own
 * order is kept, with no times.
 */
export function toOwn(p: Point): Own {
  if (isOwn(p)) return p;
  const steps: Own['steps'] = {};
  const step = new Map<string, number>();
  for (const w of onField(p)) {
    const at = (e: TrackEvent) => e.phase * 1000 + e.beat;
    const orders = [...new Set([1, ...p.events.filter(mine(w)).map(at)])].sort((a, b) => a - b);
    orders.forEach((o, i) => step.set(`${keyOf(w)}:${o}`, i + 1));
    steps[keyOf(w)] = orders.map(() => null);
  }
  return { ...p, steps, clock: undefined, watch: undefined, events: p.events.map((e) => ({ ...e, beat: step.get(`${keyOf(e)}:${e.phase * 1000 + e.beat}`) ?? 1 })) };
}

/** The player a change was about, if it was about one. */
export function whoChanged(a: Point | undefined, b: Point | undefined): Who | undefined {
  if (!a || !b || a.id !== b.id) return undefined;
  const key = Object.keys({ ...a.steps, ...b.steps }).find((k) => a.steps?.[k] !== b.steps?.[k]);
  if (key) return { team: key.slice(0, 1) as TeamKey, player: key.slice(2) };
  const e = b.events.filter((q) => !a.events.includes(q)).at(-1) ?? a.events.filter((q) => !b.events.includes(q)).at(-1);
  return e && { team: e.team, player: e.player };
}

// ---- What a point says about time ----
/** How long the point really lasted (ms). Undefined unless the clock ran through all of it. */
export const lengthOf = (p: Own): number | undefined => (p.film || p.cut || p.from ? undefined : clockLength(p.clock));
/** How long a player was in it (ms), when that's known. */
export function aliveFor(p: Own, w: Who): number | undefined {
  const all = p.open?.[keyOf(w)]?.out ? undefined : lengthOf(p);
  const out = p.events.find((e) => e.kind === 'out' && mine(w)(e));
  if (all === undefined || !out) return all;
  // A breakout out logged late (catching up) has no real time.
  if (out.t === undefined || (out.phase === 0 && out.t > BREAK_OVER)) return undefined;
  return Math.min(out.t, all);
}

/** Where a player was over the point: each spot, and from when. Undefined when any of those times isn't known. */
export function spotsHeld(p: Own, w: Who): Array<{ at: Pt; from: number }> | undefined {
  if (cutShort(p, w) || p.open?.[keyOf(w)]?.spot) return undefined;
  const b = playedOf(p);
  const slot = onField(p).findIndex((x) => x.team === w.team && x.player === w.player);
  const out: Array<{ at: Pt; from: number }> = [{ at: spotAfter(b, slot, 1), from: 0 }];
  for (let k = 2; k <= Math.max(stepsSet(p, w), ...b.slots[slot].steps.map((s) => s.beat)); k++) {
    const t = p.steps[keyOf(w)]?.[k - 1];
    // Drawn, but never Set: when they got there isn't known.
    if (typeof t !== 'number') {
      if (didIn(p, w, k)) return undefined;
      continue;
    }
    out.push({ at: spotAfter(b, slot, k), from: t });
  }
  return out;
}

/** Everywhere a player may have been standing when something was tapped. One spot = it's known. None = nobody can say. */
export function maybeAt(p: Own, w: Who, when: Tapped): Pt[] {
  const b = playedOf(p);
  const slot = onField(p).findIndex((x) => x.team === w.team && x.player === w.player);
  if (slot < 0 || p.open?.[keyOf(w)]?.spot) return [];
  const n = Math.max(1, stepsSet(p, w), ...b.slots[slot].steps.map((s) => s.beat));
  let spots: Pt[] = [];
  for (let k = 1; k <= n; k++) {
    if (k > 1 && !didIn(p, w, k)) continue;
    const o = k === 1 ? -1 : orderOf(stepTap(p, w, k), when);
    if (o !== undefined && o > 0) break;
    // Known to be there by then, so the spots before it are out.
    if (k > 1 && o !== undefined) spots = [];
    // Hit on the way there: they may never have made it.
    if (cutShort(p, w) === k) spots.push(spotAfter(b, slot, k - 1));
    spots.push(spotAfter(b, slot, k));
  }
  return spots;
}

// ---- The clock, touched during a point ----
/**
 * The game clock was stopped, started, or moved, so how long things lasted isn't known any more. Except when it was
 * stopped once and nothing came after it but the result: then the stop was the end (`stopped`, by the game clock).
 */
export function touchClock(p: Own, was: GameClock | undefined, now: GameClock): Own {
  const stop = !p.cut && p.clock?.end === undefined && was?.at !== undefined && now.at === undefined;
  return { ...p, cut: true, stopped: stop ? now.acc : undefined };
}
/** Something was scouted after the stop, so the stop wasn't the end. */
export const afterStop = (was: Point | undefined, p: Point): Point =>
  p.stopped !== undefined && was && (p.events !== was.events || p.steps !== was.steps || p.watch !== was.watch) ? { ...p, stopped: undefined } : p;
/** Undo is for what was logged: the game clock, and that it was touched during a point, stay as they are. */
export function withClock(to: Match, now: Match): Match {
  const c = now.gameClock;
  const cut = new Set(now.points.filter((p) => p.cut).map((p) => p.id));
  const points = to.points.map((p) => {
    if (cut.has(p.id) && p.started && !p.cut) return { ...p, cut: true, stopped: undefined };
    // Stopped back then, but it has run or moved since: that stop wasn't the end.
    return p.stopped !== undefined && (c?.at !== undefined || c?.acc !== p.stopped) ? { ...p, stopped: undefined } : p;
  });
  return { ...to, gameClock: c, points };
}
/**
 * The point is over: `t` is now, by the game clock. Ended once: a changed result later keeps the real end. Later than
 * any point lasts, the result was tapped late (or the clock stopped late), so when it ended isn't known.
 */
export function endClock(p: Point, t: number | undefined): Point {
  if (p.done) return p;
  const q = p.stopped === undefined ? p : { ...p, cut: undefined, stopped: undefined };
  const end = p.stopped ?? t;
  if (q.clock?.end !== undefined || q.film || end === undefined || end - (q.clock?.['0:1'] ?? end) > LONGEST) return q;
  return { ...q, clock: { ...q.clock, end } };
}


// ---- The time of day, so two scouts' copies of a point can be lined up ----
/**
 * Start was tapped `now`. From video, that says nothing about when it was played, and neither does anything saved if it
 * was live before. A point already under way with no start saved keeps none: its real one isn't known.
 */
export const beginAt = (p: Own, now: number): Own => (p.film ? asFilm(p) : p.cut || p.began !== undefined ? p : { ...p, began: now });
/** The result was tapped `now`. The game clock knows the end better, if it was stopped there and ran all the way. */
export function endAtTime(p: Point, now: number): Point {
  if (p.began === undefined || p.ended !== undefined) return p;
  const lasted = isOwn(p) ? lengthOf(p) : undefined;
  return { ...p, ended: lasted === undefined ? now : p.began + lasted };
}

// ---- Playing it back ----
export interface Show {
  b: Played;
  men: Who[];
  /** Seconds until the last thing has finished. */
  total: number;
  /** Seconds, by the clock, if this point has them. Else everyone's steps are just played one after another. */
  timed: boolean;
  /** Each player's steps, in order, and when they went out. */
  slots: Array<{ steps: Array<{ beat: number; from: number; lasts: number }>; out?: number; short?: boolean }>;
  /** When what's playing has no known order: [from, to] in seconds. */
  unsure: Array<[number, number]>;
}
/**
 * The point laid out in time: the breakout together, then each step at the time it was Set. Things Set close together
 * start together, and anything with no known time follows that player's own last step. Both are marked `unsure`.
 */
export function showOf(p: Own): Show {
  const b = playedOf(p);
  const men = onField(p);
  const outs = men.map((w) => p.events.find((e) => e.kind === 'out' && mine(w)(e)));
  const list = men.map((_, i) => b.slots[i].steps.map((s) => s.beat));
  const outAt = outs.map((e) => (e?.phase ? outTap(p, e).t : undefined));
  const timed = !p.cut && (men.some((w) => p.steps[keyOf(w)]?.some((t) => t !== null)) || outs.some((e) => e?.t !== undefined));
  // Taps in a row, each close to the one before, start together at the first one's time.
  const taps = men.flatMap((w, i) => [...list[i].filter((k) => k > 1).map((k) => stepTap(p, w, k).t), outAt[i]].flatMap((t) => (typeof t === 'number' ? [{ i, t }] : []))).sort((x, y) => x.t - y.t);
  const groups: Array<{ from: number; to: number; who: Set<number> }> = [];
  for (const { i, t } of taps) {
    const g = groups.at(-1);
    if (g && t - g.to < NEAR) (g.to = t), g.who.add(i);
    else groups.push({ from: t, to: t, who: new Set([i]) });
  }
  const starts = (t: number) => groups.find((g) => t >= g.from && t <= g.to)!.from / 1000;
  const unsure: Show['unsure'] = [];
  const slots: Show['slots'] = men.map(() => ({ steps: [] }));
  const end = men.map(() => 0);
  const put = (i: number, k: number, from: number) => {
    const lasts = stepLasts(b, i, k);
    slots[i].steps.push({ beat: k, from, lasts });
    end[i] = from + lasts;
  };
  list.forEach((l, i) => l.includes(1) && put(i, 1, 0));
  // Runs can take longer to play than to happen, so the breakout is over for everyone before the rest begins.
  const broke = Math.max(0, ...end);
  if (!timed) {
    let at = broke;
    const n = Math.max(1, ...list.flat());
    for (let k = 2; k <= n; k++) {
      const who = men.flatMap((_, i) => (list[i].includes(k) ? [i] : []));
      who.forEach((i) => put(i, k, at + 0.4));
      if (who.length) unsure.push([at, Math.max(at, ...who.map((i) => end[i]))]);
      at = Math.max(at, ...who.map((i) => end[i]));
    }
  } else
    list.forEach((l, i) => {
      for (const k of l) {
        if (k < 2) continue;
        const { t } = stepTap(p, men[i], k);
        const due = typeof t === 'number' ? starts(t) : 0;
        const from = Math.max(broke, end[i], due);
        put(i, k, from);
        // Held up by a run that takes longer to play than it took, enough to land after something tapped later.
        if (typeof t !== 'number' || from - due >= NEAR / 1000) unsure.push([from, end[i]]);
      }
    });
  outs.forEach((e, i) => {
    if (!e) return;
    // Hit somewhere on a run: they go down partway, and the replay says the spot isn't known.
    const ran = slots[i].steps.find((s) => s.beat === cutShort(p, men[i]));
    if (ran) {
      slots[i].out = ran.from + ran.lasts / 2;
      slots[i].short = true;
      if (e.phase) unsure.push([ran.from, ran.from + ran.lasts]);
      return;
    }
    slots[i].out = Math.max(end[i], typeof outAt[i] === 'number' ? starts(outAt[i]) : 0);
    if (e.phase && typeof outAt[i] !== 'number') unsure.push([end[i], end[i] + 1]);
  });
  // Two outs on the break: they show where each run ends, which says nothing about who went first.
  const broken = outs.flatMap((e, i) => (e && !e.phase ? [slots[i].out!] : []));
  if (broken.length > 1) unsure.push([Math.min(...broken), Math.max(...broken) + 1]);
  // Tapped close together: unsure from the first of them until the last is done.
  for (const g of groups) {
    if (g.who.size < 2) continue;
    const spans = [...g.who].flatMap((i): Array<[number, number]> => {
      const inIt = (t: number | null | undefined) => typeof t === 'number' && t >= g.from && t <= g.to;
      return [...slots[i].steps.filter((s) => s.beat > 1 && inIt(stepTap(p, men[i], s.beat).t)).map((s): [number, number] => [s.from, s.from + s.lasts]), ...(inIt(outAt[i]) ? [[slots[i].out!, slots[i].out! + 1] as [number, number]] : [])];
    });
    unsure.push([Math.min(...spans.map((s) => s[0])), Math.max(...spans.map((s) => s[1]))]);
  }
  return { b, men, timed, slots, unsure, total: Math.max(1, ...end, ...slots.map((s) => s.out ?? 0)) + 0.6 };
}
/** What a slot is doing `t` seconds in: the step, and how far into it. */
export function slotAt(s: Show, i: number, t: number): { beat: number; sec: number; lasts: number } {
  const on = s.slots[i].steps.filter((x) => x.from <= t).at(-1);
  return on ? { beat: on.beat, sec: t - on.from, lasts: on.lasts } : { beat: 0, sec: 0, lasts: 0 };
}
