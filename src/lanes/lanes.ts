// Shooting a lane from Plan or Walk as the player (Goldy, Dec 31). What opens it, and the lane that comes back. The
// shooting itself is the game's (src/play), and it only ever gets copies, so it can't change a plan.
import { markHeights } from '../lib/marks.ts';
import { STD_PAINT, laneFlight } from '../physics/lanes.ts';
import type { Opp } from '../lib/sight';
import type { Mark } from '../lib/types';

/** An opp to shoot at. They stand still. */
export interface Target {
  x: number;
  y: number;
  low: boolean;
}

export interface LaneStart {
  /** Where the shooter's feet are, ft. */
  x: number;
  y: number;
  /** Which way they look at first, in degrees (0 = toward +x). */
  look: number;
  /** Just where you stood in 3D. Without it, the game tucks the shooter in behind a bunker that's right there. */
  here?: true;
  /** The lane's own barrel height, if it has one: the shooter stands or crouches to match, ft. */
  barrel?: number;
  /** What it's called on the screen and the slide. */
  name: string;
  opps: Target[];
  /** Whether a shot can be saved. Off in a plan someone sent. */
  save: boolean;
}

/** A shot to keep: where the paint left the barrel, and where it got to. Heights and field spots in ft. */
export interface LaneShot {
  from: [number, number, number];
  to: [number, number, number];
  /** How far up the barrel pointed, in degrees. */
  up: number;
}

/** An opp this close to a lane's end is who it's for. */
const AT_END = 6;
const turned = (x0: number, y0: number, x1: number, y1: number) => (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
const targets = (opps: Opp[]): Target[] => opps.map((o) => ({ x: o.x, y: o.y, low: o.pose !== 'standing' }));

/** From where you stand in 3D. `yaw` is the view's own, in radians. */
export function startHere(x: number, y: number, yaw: number, opps: Opp[], save: boolean): LaneStart {
  return { x, y, look: (Math.atan2(-Math.cos(yaw), -Math.sin(yaw)) * 180) / Math.PI + 0, here: true, name: 'Your shot', opps: targets(opps), save };
}

/** As the shooter of a lane, or as a runner at the end of their breakout. A bounce shot has no start to shoot from yet. */
export function startOn(m: Mark, opps: Opp[], save: boolean): LaneStart | null {
  const p = m.points;
  const [x1, y1] = p.slice(-2);
  if (m.layer === 'breakout') return { x: x1, y: y1, look: p[0] < 75 ? 0 : 180, name: m.name?.trim() || 'Breakout', opps: targets(opps), save };
  if (m.layer !== 'lane') return null;
  const all = targets(opps);
  // A lane is for somebody: with no opp there, one stands at its end.
  if (!all.some((o) => Math.hypot(o.x - x1, o.y - y1) <= AT_END)) all.push({ x: x1, y: y1, low: markHeights(m)[1] < 2.5 });
  return { x: p[0], y: p[1], look: turned(p[0], p[1], x1, y1), name: m.name?.trim() || 'Lane', ...(m.heights && { barrel: m.heights[0] }), opps: all, save };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** A saved shot is an ordinary lane, with its own barrel and target heights. Null for a shot too short to draw. */
export function shotMark(s: LaneShot, id: string): Mark | null {
  const d = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
  if (d < 2) return null;
  const [flat, high] = [false, true].map((lob) => laneFlight(d, s.from[2], s.to[2], STD_PAINT, lob)?.aimDeg);
  const lob = high !== undefined && (flat === undefined || Math.abs(high - s.up) < Math.abs(flat - s.up));
  return {
    id,
    layer: 'lane',
    points: [r1(s.from[0]), r1(s.from[1]), r1(s.to[0]), r1(s.to[1])],
    heights: [r2(s.from[2]), r2(Math.max(0, s.to[2]))],
    hand: [0, 1],
    ...(lob && { lob: true as const }),
  };
}
