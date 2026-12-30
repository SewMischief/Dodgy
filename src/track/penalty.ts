// Who a penalty puts out: the player it's on, and the teammates pulled with them. Nobody goes out twice.
import { pkey, stateAt } from './logic';
import type { PenaltyLevel, Phase, Point, TrackEvent } from './types';

/** The moment on screen, or the end of a point where players have steps of their own. */
type At = { phase: Phase; beat: number };

/** The point without the outs this penalty made: they came after it, and picking again replaces them. */
function without(p: Point, flag: TrackEvent): Point {
  const i = p.events.findIndex((e) => e.id === flag.id);
  const made = (e: TrackEvent, k: number) =>
    k > i && e.kind === 'out' && e.cause === 'Pulled on penalty' && e.team === flag.team && (e.player === flag.player || !!flag.pulled?.includes(e.player));
  return { ...p, events: p.events.filter((e, k) => !made(e, k)) };
}

/** Whether the player it's on was out before it, so it only pulls teammates. */
export const wasOut = (p: Point, flag: TrackEvent, at: At) => stateAt(without(p, flag), at.phase, at.beat).get(pkey(flag.team, flag.player))?.alive === false;

/** The point with a penalty's level and the teammates picked, and everyone it puts out. `out` makes a player's out. */
export function pull(p: Point, id: string, picked: string[], level: PenaltyLevel, at: At, out: (player: string) => TrackEvent): Point {
  const flag = p.events.find((e) => e.id === id);
  if (!flag) return p;
  const q = without(p, flag);
  const on = stateAt(q, at.phase, at.beat);
  const gone = [flag.player, ...picked].filter((x) => on.get(pkey(flag.team, x))?.alive !== false);
  return { ...q, events: [...q.events.map((e) => (e === flag ? { ...e, pulled: picked, level } : e)), ...gone.map(out)] };
}
