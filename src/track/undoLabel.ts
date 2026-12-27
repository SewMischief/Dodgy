import type { Match, TrackEvent } from './types';

/**
 * What Undo would take back, in a few words, so the big Undo button can say it before you press it.
 * prev = the match before the last change, now = the match after it, pi = the point on screen.
 */
export function lastChange(prev: Match | undefined, now: Match, pi: number, describe: (e: TrackEvent) => string): string | undefined {
  if (!prev) return undefined;
  const a = prev.points[pi];
  const b = now.points[pi];
  if (!a || !b || prev.points.length !== now.points.length || a.done !== b.done || a.winner !== b.winner) return 'Point result';
  if (a.sideA !== b.sideA) return 'Switch ends';
  // Changes are copy-on-write, so any action that is new or edited is a different object.
  const changed = b.events.filter((e) => !a.events.includes(e));
  if (changed.length) return describe(changed[changed.length - 1]);
  if (a.events.length > b.events.length) return 'Removed action';
  if (a.started !== b.started) return 'Point start';
  if (a.beats.some((n, i) => n !== b.beats[i])) return 'New moment';
  return 'Last change';
}
