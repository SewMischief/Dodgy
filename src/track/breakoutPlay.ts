import type { Breakout } from './types';
import { startSpot } from './logic.ts';

// Plays a saved breakout back as an animation. Nothing here is stored: it's worked out from the moves.
// Each moment lasts as long as its longest run (everyone runs at the same pace), or long enough to see the shooting.

/** Feet per second everyone runs at. A guess for planning, never a claim about a real player. */
export const PACE = 20;
/** Average feet per second of a ball on its way (they leave at about 290 and slow down). */
const BALL = 210;
const BALLS_PER_SEC = 8;
const SHOOT_FOR = 1.4;

type Step = Breakout['slots'][number]['steps'][number];
export interface Pose { x: number; y: number; running: boolean; step?: Step }

export const stepAt = (b: Breakout, slot: number, beat: number) => b.slots[slot].steps.find((s) => s.beat === beat);

/** Where a slot stands once `beat` is over (its start spot before any move). */
export function spotAfter(b: Breakout, slot: number, beat: number): [number, number] {
  let at: Step | undefined;
  for (const s of b.slots[slot].steps) if (s.beat <= beat && (!at || s.beat > at.beat)) at = s;
  return at ? [at.x, at.y] : startSpot('left', slot, 5);
}

const runTime = (b: Breakout, slot: number, beat: number) => {
  const [x0, y0] = spotAfter(b, slot, beat - 1);
  const [x, y] = spotAfter(b, slot, beat);
  return Math.hypot(x - x0, y - y0) / PACE;
};

/** Seconds each moment lasts, first moment first. */
export function momentLengths(b: Breakout): number[] {
  const n = Math.max(1, ...b.slots.flatMap((s) => s.steps.map((q) => q.beat)));
  return Array.from({ length: n }, (_, k) =>
    Math.max(0.6, ...b.slots.map((_, i) => runTime(b, i, k + 1) + (stepAt(b, i, k + 1)?.fire ? SHOOT_FOR : 0))),
  );
}

/** Everyone's spot `sec` seconds into moment `beat`. */
export function poseAt(b: Breakout, slot: number, beat: number, sec: number): Pose {
  const [x0, y0] = spotAfter(b, slot, beat - 1);
  const [x, y] = spotAfter(b, slot, beat);
  const run = runTime(b, slot, beat);
  const k = run ? Math.min(1, sec / run) : 1;
  return { x: x0 + (x - x0) * k, y: y0 + (y - y0) * k, running: k < 1, step: stepAt(b, slot, beat) };
}

/** Balls in the air `sec` seconds into moment `beat`: [tail x, y, front x, y]. Only for shots someone put a target on. */
export function ballsAt(b: Breakout, slot: number, beat: number, sec: number): Array<[number, number, number, number]> {
  const st = stepAt(b, slot, beat);
  if (!st || st.tx === undefined || st.ty === undefined || !(st.fire || st.shooting)) return [];
  const run = runTime(b, slot, beat);
  const from = st.shooting ? 0 : run;
  const until = st.fire ? Infinity : run;
  const out: Array<[number, number, number, number]> = [];
  for (let k = Math.max(0, Math.ceil((sec - 1) * BALLS_PER_SEC)); k / BALLS_PER_SEC <= sec; k++) {
    const left = k / BALLS_PER_SEC;
    if (left < from || left > until) continue;
    const p = poseAt(b, slot, beat, left);
    const d = Math.hypot(st.tx - p.x, st.ty - p.y);
    const go = (sec - left) * BALL;
    if (!d || go > d) continue;
    const at = (f: number): [number, number] => [p.x + ((st.tx! - p.x) * f) / d, p.y + ((st.ty! - p.y) * f) / d];
    out.push([...at(Math.max(0, go - 4)), ...at(go)]);
  }
  return out;
}
