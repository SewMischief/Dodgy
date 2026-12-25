// How a paintball flies in Play: the physics deck's math (src/physics/ballistics.ts). Standard paint (3 g, 290 ft/s out of
// the barrel), the deck's drag for it at 70°F and sea level, aimed no higher than 15°, and Shot sim's Medium spread.
// Pure math with no Three.js, so it can be tested on its own. Feet and seconds.
import { G, dragK, fly } from '../physics/ballistics.ts';
import { SPREADS, strayFor } from '../physics/shotSim.ts';

export const BALL_SPEED = 290;
export const GRAVITY = G;
/** Air drag (a = -DRAG·|v|·v, per foot): the deck's k for 3 g .685 at 70°F, sea level (0.0072081). Goldy's pick, Dec 13. */
export const DRAG = dragK();
/** The highest a shot is ever aimed (Goldy: never more than 15° up), as in the deck. */
export const MAX_LOFT = (15 * Math.PI) / 180;
/**
 * Spread: each shot leaves a little off the aim, in a bell curve. This is the standard deviation (radians) on each axis,
 * Shot sim's Medium: measured, an average miss of 7 in at 74.5 ft.
 */
export const SPREAD = strayFor(SPREADS[1].missIn);

const deg = (rad: number) => (rad * 180) / Math.PI;

/** Height of a shot (relative to where it left) when it has gone `dist` feet across the ground, fired at `elev` radians. */
export function heightAt(elev: number, dist: number): number {
  return fly(BALL_SPEED, DRAG, deg(elev), dist, { height: 0, ground: false, dt: 1e-3 })?.y ?? -Infinity;
}

/** How far a shot goes before it comes down to `drop` feet below the barrel (shooting height 5 ft means drop 5 to reach the ground). */
export function reach(elev: number, drop: number): number {
  let x = 0;
  fly(BALL_SPEED, DRAG, deg(elev), 1e4, { height: drop, dt: 1e-3, onStep: (p) => (x = p.x) });
  return x;
}

/**
 * The launch angle (radians above flat) that lands a shot `dist` feet away and `rise` feet higher (negative = lower).
 * Paintballs drop, so this aims a little up. Past reach it aims at the 15° limit.
 */
export function aimElevation(dist: number, rise: number): number {
  let lo = Math.atan2(rise, dist) - 0.05;
  let hi = MAX_LOFT;
  if (heightAt(hi, dist) < rise) return hi; // out of reach: the farthest lob
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (heightAt(mid, dist) < rise) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** A bell-curve random number (mean 0, standard deviation 1). Pass your own `rand` to repeat a pattern in tests. */
export function gauss(rand: () => number = Math.random): number {
  const u = Math.max(1e-9, rand());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

/** A body for hit tests: a capsule from point a to point b (feet, scene x/y/z) with radius r. */
export interface Capsule {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  r: number;
}

/** Half a body's width for hits, feet. */
export const BODY_R = 0.85;
/**
 * The top of a body's middle line (feet up), so the hit zone ends at the head you see. Measured on the figure: 94% of
 * a player's height standing, and 63.5% crouched.
 */
export const bodyTop = (height: number, crouched: boolean) => height * (crouched ? 0.635 : 0.94) - BODY_R;

/**
 * Does a ball flying from p to q pass through the body? Returns how far along (0 to 1) it gets hit, or -1.
 * (Closest approach between the ball's path and the body's middle line, compared with the body's radius.)
 */
export function hitBody(px: number, py: number, pz: number, qx: number, qy: number, qz: number, c: Capsule): number {
  const dx = qx - px, dy = qy - py, dz = qz - pz;
  const ex = c.bx - c.ax, ey = c.by - c.ay, ez = c.bz - c.az;
  const wx = px - c.ax, wy = py - c.ay, wz = pz - c.az;
  const a = dx * dx + dy * dy + dz * dz;
  const b = dx * ex + dy * ey + dz * ez;
  const cc = ex * ex + ey * ey + ez * ez;
  const d = dx * wx + dy * wy + dz * wz;
  const e = ex * wx + ey * wy + ez * wz;
  const den = a * cc - b * b;
  let s = den > 1e-9 ? (b * e - cc * d) / den : 0;
  s = Math.max(0, Math.min(1, s));
  let t = cc > 1e-9 ? (b * s + e) / cc : 0;
  if (t < 0 || t > 1) {
    t = Math.max(0, Math.min(1, t));
    s = a > 1e-9 ? Math.max(0, Math.min(1, (b * t - d) / a)) : 0;
  }
  const x = px + dx * s - (c.ax + ex * t);
  const y = py + dy * s - (c.ay + ey * t);
  const z = pz + dz * s - (c.az + ez * t);
  return x * x + y * y + z * z <= c.r * c.r ? s : -1;
}

/**
 * How far along your look (from o, unit direction d) the crosshair sits on the nearest body, or -1 if it's on nobody
 * within `far` feet. Shots aim at this, not at whatever is behind the body.
 */
export function bodyUnderAim(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, far: number, bodies: Capsule[]): number {
  let best = -1;
  for (const c of bodies) {
    const f = hitBody(o.x, o.y, o.z, o.x + d.x * far, o.y + d.y * far, o.z + d.z * far, c);
    if (f >= 0 && (best < 0 || f * far < best)) best = f * far;
  }
  return best;
}

/** How far to the side of someone (radians) you can aim and still be shooting at them: room to lead a runner. */
const LEAD = (6 * Math.PI) / 180;

/**
 * How far along your look someone stands whom you're leading: the crosshair is beside them, close enough to be for them,
 * and not over their head or in the dirt. -1 if there's nobody, nearer than `far` feet. A led shot is held for their distance.
 */
export function leadUnderAim(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, far: number, bodies: Capsule[]): number {
  const flat = Math.hypot(d.x, d.z);
  let best = -1;
  let off = LEAD;
  for (const c of bodies) {
    const [x, z] = [c.ax - o.x, c.az - o.z];
    const ahead = (x * d.x + z * d.z) / flat;
    const side = Math.abs(x * d.z - z * d.x) / flat;
    const y = o.y + (d.y * ahead) / flat;
    if (ahead <= 0 || ahead / flat >= far || y < 0 || y > c.by + c.r) continue;
    const a = Math.atan2(side, ahead);
    if (a < off) (off = a), (best = ahead / flat);
  }
  return best;
}
