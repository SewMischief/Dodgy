// E3 (Goldy, Dec 15): never make false data about what someone did or didn't do.
// - Watched stretches: hold a player's circle in Track to watch them from that beat on, or "Watch everyone".
//   Only watched beats feed percents. Anything else is "not seen", never "didn't do it".
// - Real seconds only: the game clock stamps beats while it runs (live); on film, the point's start and end in the
//   video give its true length. Seconds are never spread across beats as a guess.
// - Counts first: a percent shows only after MIN_SEEN sightings from MIN_GAMES games.
// Pure, so it is tested on its own.

import { LONGEST } from './pointMatch.ts';
import type { Match, Phase, Point, TeamKey, WatchSpan } from './types';

export const MIN_SEEN = 5;
export const MIN_GAMES = 2;

/** Beat order number, the same everywhere: phase * 1000 + beat. */
export const ord = (phase: Phase, beat: number) => phase * 1000 + beat;

const covers = (s: WatchSpan, at: number) => s.from <= at && (s.until === undefined || at < s.until);

/** Is this player fully watched at this beat (by their own watch, or Watch everyone)? */
export function watched(p: Point, team: TeamKey, player: string, at: number): boolean {
  return !!p.watch?.some((s) => covers(s, at) && (!s.team || (s.team === team && s.player === player)));
}

/** Is everyone on the field being watched at this beat? */
export function everyoneWatched(p: Point, at: number): boolean {
  return !!p.watch?.some((s) => !s.team && covers(s, at));
}

/**
 * Start or stop watching from this beat on. who = undefined is everyone. Stopping at the beat a watch began
 * removes it, so a mis-tap followed by a second hold leaves nothing behind.
 */
export function toggleWatch(p: Point, who: { team: TeamKey; player: string } | undefined, at: number): Point {
  const mine = (s: WatchSpan) => (who ? s.team === who.team && s.player === who.player : !s.team);
  const list = p.watch ?? [];
  const open = list.find((s) => mine(s) && covers(s, at));
  let next: WatchSpan[];
  if (open) next = list.flatMap((s) => (s !== open ? [s] : s.from >= at ? [] : [{ ...s, until: at }]));
  else next = [...list, who ? { team: who.team, player: who.player, from: at } : { from: at }];
  return { ...p, watch: next.length ? next : undefined };
}

/**
 * A moment squeezed in at this spot: watch marks and clock stamps from here on in this phase move one moment later.
 * With the game clock's time (a rewind, Goldy Dec 15), the new moment is stamped and every stamp stays true. Without
 * one, the new moment has no real time, so the point's moment clock can no longer be trusted: only its start and end stay.
 */
export function shiftForInsert(p: Point, phase: Phase, beat: number, t?: number): Point {
  const at = ord(phase, beat);
  const end = ord(phase, 999);
  const sh = (n: number) => (n >= at && n <= end ? n + 1 : n);
  const watch = p.watch?.map((s) => ({ ...s, from: sh(s.from), until: s.until === undefined ? undefined : sh(s.until) }));
  if (!p.clock) return { ...p, watch, clock: t === undefined ? undefined : { [clockKey(phase, beat)]: t } };
  if (t === undefined) return { ...p, watch, clock: Object.fromEntries(Object.entries(p.clock).filter(([k]) => k === 'end' || (k === '0:1' && at > ord(0, 1)))) };
  const clock: Record<string, number> = {};
  for (const [k, v] of Object.entries(p.clock)) {
    const [ph, b] = k.split(':').map(Number);
    clock[k === 'end' || ph !== phase || b < beat ? k : clockKey(ph as Phase, b + 1)] = v;
  }
  clock[clockKey(phase, beat)] = t;
  return { ...p, watch, clock };
}

/** The moment that was going on at game clock time t: the last one stamped at or before it. */
export function momentAt(p: Point, beats: Array<{ phase: Phase; beat: number }>, t: number): { phase: Phase; beat: number } | undefined {
  let best: { phase: Phase; beat: number } | undefined;
  for (const b of beats) {
    const s = p.clock?.[clockKey(b.phase, b.beat)];
    if (s !== undefined && s <= t) best = b;
  }
  return best;
}

/**
 * Next, after a rewind: when the clock sits between this moment and the next stamped one, the new move belongs in
 * between, so a new moment is slotted in there instead of stepping onto the later one.
 */
export function slotsIn(p: Point, phase: Phase, beat: number, t: number | undefined): boolean {
  if (t === undefined) return false;
  const next = p.clock?.[clockKey(phase, beat + 1)];
  const here = p.clock?.[clockKey(phase, beat)];
  return next !== undefined && t < next && (here === undefined || t > here);
}

/** The game clock (Goldy, Dec 15: big, runs on its own, flick to fix or rewind). at = when it last started running. */
export interface GameClock {
  acc: number;
  at?: number;
}
export const clockMs = (c: GameClock | undefined, now: number) => (c ? Math.max(0, c.acc + (c.at !== undefined ? now - c.at : 0)) : 0);
export const setClockMs = (c: GameClock | undefined, ms: number, now: number): GameClock => ({ acc: Math.max(0, ms), at: c?.at !== undefined ? now : undefined });
export const runClock = (c: GameClock | undefined, run: boolean, now: number): GameClock => ({ acc: clockMs(c, now), at: run ? now : undefined });

export const clockKey = (phase: Phase, beat: number) => `${phase}:${beat}`;

/** How long the game clock says a point lasted (ms). Not known past LONGEST: its result was tapped late. */
export function clockLength(c: Point['clock']): number | undefined {
  const ms = c?.end !== undefined && c['0:1'] !== undefined ? c.end - c['0:1'] : 0;
  return ms > 0 && ms <= LONGEST ? ms : undefined;
}

/**
 * Seconds each beat lasted, in play order, from the game clock. Undefined unless every beat and the end were
 * stamped in order: one missing stamp means the beats aren't timed (never guessed).
 */
export function beatSeconds(p: Point, beats: Array<{ phase: Phase; beat: number }>): number[] | undefined {
  const c = p.clock;
  if (!c || clockLength(c) === undefined || !beats.length) return undefined;
  const t = beats.map((b) => c[clockKey(b.phase, b.beat)]);
  t.push(c.end);
  if (t.some((x) => x === undefined)) return undefined;
  const out: number[] = [];
  for (let i = 0; i < beats.length; i++) {
    const d = (t[i + 1] - t[i]) / 1000;
    if (!(d >= 0)) return undefined;
    out.push(d);
  }
  return out;
}

/** The point's true length in seconds: from the game clock, or else the video's start and end. */
export function pointSeconds(p: Point): number | undefined {
  const ms = clockLength(p.clock);
  if (ms !== undefined) return ms / 1000;
  if (p.stream !== undefined && p.streamEnd !== undefined && p.streamEnd > p.stream) return p.streamEnd - p.stream;
  return undefined;
}

/** Enough sightings to show a percent: MIN_SEEN of them, from MIN_GAMES games or more. */
export const enough = (seen: number, games: number) => seen >= MIN_SEEN && games >= MIN_GAMES;

/** Why a percent isn't shown yet, in plain words. */
export function notEnough(seen: number, games: number): string {
  if (seen < MIN_SEEN) return `not enough data (needs ${MIN_SEEN})`;
  return games < MIN_GAMES ? `all in ${games} game · needs ${MIN_GAMES}+ games` : '';
}

/** "4:27" from seconds. */
export function fmtSecs(s: number): string {
  const r = Math.round(s);
  return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;
}

/** Every point of the game watched start to end (the whole-game button's "on" state). */
export function gameWatched(m: Match): boolean {
  return m.points.length > 0 && m.points.every((p) => !!p.watch?.some((s) => !s.team && s.from <= ord(0, 1) && s.until === undefined));
}

/**
 * The match menu's whole-game button (Goldy, Dec 15): for a game tracked fully, every point is marked watched
 * start to end. Pressed again, it takes those marks off; a player's own watch marks are kept either way.
 */
export function setGameWatched(m: Match, on: boolean): Match {
  const points = m.points.map((p) => {
    const own = (p.watch ?? []).filter((s) => s.team);
    const watch = on ? [{ from: ord(0, 1) }, ...own] : own;
    return { ...p, watch: watch.length ? watch : undefined };
  });
  return { ...m, points };
}
