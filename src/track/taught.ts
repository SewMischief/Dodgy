import { teach, type Taught } from '../play/lessons.ts';
import type { Layout } from '../lib/types';
import { loadLayout } from '../lib/store.ts';
import { outOf } from '../lib/startBoxes.ts';
import { asOneRun, type Played, spotAfter } from './breakoutPlay.ts';
import { isUprising, breakoutTeam } from './logic.ts';
import { feet, type Pt, type Shot } from './runs.ts';
import { startSpot } from './startSpot.ts';
import { isPlanBreakout, loadBreakouts, planLanes } from './store.ts';
import type { Breakout } from './types';

/** Whether Play's bots take turns with it: ours do unless switched off, and another team's only when switched on. */
export const inTurns = (b: Breakout) => (b.ai === undefined ? isUprising(breakoutTeam(b)) : b.ai !== false);
export const nameOf = (b: Breakout) => (isPlanBreakout(b) ? 'From Plan' : b.name);

/** How far along a route a spot is (0 to 1, or right at its start within 6 ft of it), and how far off it, in feet. */
function along(via: number[], [x, y]: Pt): { at: number; off: number } {
  const P = Array.from({ length: via.length >> 1 }, (_, i): Pt => [via[i * 2], via[i * 2 + 1]]);
  const run = feet(P);
  let best = { at: 0, off: Math.hypot(P[0][0] - x, P[0][1] - y) };
  for (let i = 1; i < P.length; i++) {
    const [[ax, ay], [bx, by]] = [P[i - 1], P[i]];
    const long = run[i] - run[i - 1];
    if (!long) continue;
    const k = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long ** 2));
    const off = Math.hypot(ax + (bx - ax) * k - x, ay + (by - ay) * k - y);
    if (off < best.off) best = { at: (run[i - 1] + long * k) / run.at(-1)!, off };
  }
  return best.at * run.at(-1)! < 6 ? { ...best, at: 0 } : best;
}

/**
 * Plan's breakout as Play runs it. Plan's lanes are lines of their own, so each one goes to the runner whose route it starts
 * on. One that starts by the box and on nobody's route is someone who stays there and shoots.
 */
function fromPlan(b: Breakout, lanes: number[][], /** How far out still counts as by the box. */ nearBox: number): Played {
  const p = asOneRun(b);
  for (const [x, y, tx, ty] of lanes) {
    const near = p.slots
      .map((s) => ({ s: s.steps[0], ...(s.steps[0]?.via ? along(s.steps[0].via, [x, y]) : { at: 0, off: Math.hypot((s.steps[0]?.x ?? 999) - x, (s.steps[0]?.y ?? 0) - y) }) }))
      .sort((q, r) => q.off - r.off)[0];
    const shot = (at: number): Shot => ({ a: at, b: at, tx, ty, still: true });
    if (near.off > 4 && x < nearBox && p.slots.length < 5) p.slots.push({ label: `Shooter ${p.slots.length + 1}`, steps: [{ beat: 1, x, y, via: [x, y], shots: [shot(0)] }] });
    else if (near.off <= 8) near.s.shots = [...(near.s.shots ?? []), shot(near.at > 0.9 ? 1 : near.at)];
  }
  return p;
}

/** A layout's breakout as Play and its picker use it: five players, in order across the start box. */
export function forPlay(b: Breakout, layout?: Layout): Played {
  const p = isPlanBreakout(b) ? fromPlan(b, layout ? planLanes(layout) : [], outOf(layout, 'left', 14).x) : b;
  // On a layout with its own start boxes, every breakout says where its five start.
  if (!isPlanBreakout(b)) return layout?.startBoxes ? { ...p, starts: p.slots.map((_, i) => startSpot('left', i, 5, layout)) } : p;
  const slots = p.slots.map((s, i) => ({ s, y: spotAfter(p, i, 0)[1] })).sort((q, r) => q.y - r.y).map((q) => q.s);
  while (slots.length < 5) slots.push({ label: `P${slots.length + 1}`, steps: [] });
  return { ...p, slots, starts: slots.map((_, i) => startSpot('left', i, 5, layout)) };
}

/** What Play's bots run on a layout: every breakout saved for it that has something drawn. */
export async function taughtOn(layoutId: string): Promise<Taught> {
  const [list, layout] = await Promise.all([loadBreakouts(layoutId), loadLayout(layoutId)]);
  return teach(list.map((b) => ({ b: forPlay(b, layout), name: nameOf(b), on: inTurns(b) })));
}
