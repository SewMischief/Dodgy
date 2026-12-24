import type { Breakout } from './types';
import { FIELD_LENGTH } from '../lib/types.ts';
import { startSpot } from './startSpot.ts';

// Plays a saved breakout back as an animation. Nothing here is stored: it's worked out from the moves.
// Each moment lasts as long as its longest run (everyone runs at the same pace), or long enough to see the shooting.

/** Feet per second everyone runs at. A guess for planning, never a claim about a real player. */
export const PACE = 20;
/** Average feet per second of a ball on its way (they leave at about 290 and slow down). */
const BALL = 210;
const BALLS_PER_SEC = 8;
const SHOOT_FOR = 1.4;

export type Step = Breakout['slots'][number]['steps'][number] & {
  /** The whole route [x, y, ...], first point first, when it isn't a straight line. Only for playing, never saved. */
  via?: number[];
};
export type Played = Omit<Breakout, 'slots'> & { slots: Array<{ label: string; steps: Step[] }> };

export const stepAt = (b: Played, slot: number, beat: number) => b.slots[slot].steps.find((s) => s.beat === beat);

/** Where a slot stands once `beat` is over (its start spot before any move). */
export function spotAfter(b: Played, slot: number, beat: number): [number, number] {
  let at: Step | undefined;
  for (const s of b.slots[slot].steps) if (s.beat <= beat && (!at || s.beat > at.beat)) at = s;
  // Plan's runs start where they were drawn.
  const first = b.slots[slot].steps[0];
  if (!at && first?.via) return [first.via[0], first.via[1]];
  return at ? [at.x, at.y] : startSpot('left', slot, 5);
}

/** The route a slot takes in one moment. */
const route = (b: Played, slot: number, beat: number): number[] => stepAt(b, slot, beat)?.via ?? [...spotAfter(b, slot, beat - 1), ...spotAfter(b, slot, beat)];

const runTime = (b: Played, slot: number, beat: number) => {
  const r = route(b, slot, beat);
  let ft = 0;
  for (let i = 2; i < r.length; i += 2) ft += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]);
  return ft / PACE;
};

/** Plan's breakout as one moment: each runner takes their whole drawn route in one go. */
export function asOneRun(b: Breakout): Played {
  return {
    ...b,
    slots: b.slots.map((s) => {
      const steps = [...s.steps].sort((p, q) => p.beat - q.beat);
      const end = steps[steps.length - 1];
      return { ...s, steps: end ? [{ beat: 1, x: end.x, y: end.y, via: steps.flatMap((p) => [p.x, p.y]) }] : [] };
    }),
  };
}

/** How far along a run (0 to 1) a point is, by the nearest spot on it. */
export function along([x, y]: [number, number], [x0, y0]: [number, number], [x1, y1]: [number, number]): number {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const d = dx * dx + dy * dy;
  return d ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / d)) : 0;
}

/** Where they aim until it's changed: the other team's same spot, straight across the field. */
export const acrossFrom = (x: number, y: number): [number, number] => [FIELD_LENGTH - x, y];

/** Seconds each moment lasts, first moment first. */
export function momentLengths(b: Played): number[] {
  const n = Math.max(1, ...b.slots.flatMap((s) => s.steps.map((q) => q.beat)));
  return Array.from({ length: n }, (_, k) =>
    Math.max(0.6, ...b.slots.map((_, i) => runTime(b, i, k + 1) + (stepAt(b, i, k + 1)?.fire ? SHOOT_FOR : 0))),
  );
}

/** Everyone's spot `sec` seconds into moment `beat`. */
export function poseAt(b: Played, slot: number, beat: number, sec: number): [number, number] {
  const r = route(b, slot, beat);
  let left = Math.max(0, sec) * PACE;
  for (let i = 2; i < r.length; i += 2) {
    const [x0, y0, x, y] = r.slice(i - 2, i + 2);
    const d = Math.hypot(x - x0, y - y0);
    if (left < d) return [x0 + ((x - x0) * left) / d, y0 + ((y - y0) * left) / d];
    left -= d;
  }
  return [r[r.length - 2], r[r.length - 1]];
}

/**
 * Balls in the air `sec` seconds into moment `beat`: [tail x, y, front x, y]. Only for shots someone
 * drew: an aim line on its own may be just looking, so it never shows paint.
 */
export function ballsAt(b: Played, slot: number, beat: number, sec: number): Array<[number, number, number, number]> {
  const st = stepAt(b, slot, beat);
  if (!st || !(st.fire || st.burst) || st.tx === undefined || st.ty === undefined) return [];
  const run = runTime(b, slot, beat);
  const shooting = (t: number) => (t >= run ? !!st.fire : st.burst ? st.burst.some((a, i) => i % 2 === 0 && t >= a * run && t <= st.burst![i + 1] * run) : !!st.shooting);
  const out: Array<[number, number, number, number]> = [];
  for (let k = Math.max(0, Math.ceil((sec - 1) * BALLS_PER_SEC)); k / BALLS_PER_SEC <= sec; k++) {
    const left = k / BALLS_PER_SEC;
    if (!shooting(left)) continue;
    const [x, y] = poseAt(b, slot, beat, left);
    const [dx, dy] = [st.tx - x, st.ty - y];
    const d = Math.hypot(dx, dy);
    const go = (sec - left) * BALL;
    if (!d || go > d) continue;
    const at = (f: number): [number, number] => [x + (dx * f) / d, y + (dy * f) / d];
    out.push([...at(Math.max(0, go - 4)), ...at(go)]);
  }
  return out;
}
