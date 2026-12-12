// How a paintball flies (Goldy's numbers, Dec 12): a .685 ball of 3 to 3.5 g leaving at about 300 ft/s, real air drag,
// never lofted more than 15°, and a spread about 1 ft across at 50 ft and 2 ft across at 100 ft.
// Pure math with no Three.js, so it can be tested on its own. Feet and seconds.

export const BALL_SPEED = 300;
export const GRAVITY = 32.2;
/**
 * Air drag (a = -DRAG·|v|·v, per foot). Measured on a real 3 g paintball (chronographs: 290.5 ft/s at the barrel,
 * 205.7 ft/s at 50 ft), and it matches a smooth .685 sphere. A break shot from a 5 ft barrel lands 155 ft away at about 2° up.
 */
export const DRAG = 0.0069;
/** The most a shot is ever lofted (Goldy: never more than 15°). About 280 ft from gun height. */
export const MAX_LOFT = (15 * Math.PI) / 180;
/**
 * Spread: each shot leaves a little off the aim, in a bell curve. This is the standard deviation (radians) on each axis.
 * About 95 in 100 shots land inside a circle 1 ft across at 50 ft (and 2 ft across at 100 ft).
 */
export const SPREAD = 0.5 / 50 / 2.45;

/** Height of a shot when it has gone `dist` feet across the ground, fired at `elev` radians. -Infinity if it falls short. */
export function heightAt(elev: number, dist: number): number {
  let x = 0;
  let y = 0;
  let vx = BALL_SPEED * Math.cos(elev);
  let vy = BALL_SPEED * Math.sin(elev);
  const h = 0.004;
  for (let i = 0; i < 2000; i++) {
    const v = Math.hypot(vx, vy);
    vx -= DRAG * v * vx * h;
    vy -= (DRAG * v * vy + GRAVITY) * h;
    const nx = x + vx * h;
    const ny = y + vy * h;
    if (nx >= dist) return y + ((ny - y) * (dist - x)) / (nx - x || 1);
    x = nx;
    y = ny;
    if (y < -60) break;
  }
  return -Infinity;
}

/** How far a shot goes before it comes down to `drop` feet below the barrel (gun height = 4 ft means drop 4 to reach the ground). */
export function reach(elev: number, drop: number): number {
  let x = 0;
  let y = 0;
  let vx = BALL_SPEED * Math.cos(elev);
  let vy = BALL_SPEED * Math.sin(elev);
  const h = 0.002;
  for (let i = 0; i < 10000; i++) {
    const v = Math.hypot(vx, vy);
    vx -= DRAG * v * vx * h;
    vy -= (DRAG * v * vy + GRAVITY) * h;
    x += vx * h;
    y += vy * h;
    if (y <= -drop) return x;
  }
  return x;
}

/**
 * The launch angle (radians above flat) that lands a shot `dist` feet away and `rise` feet higher (negative = lower).
 * Paintballs drop, so this aims a little up. Past reach (or needing more than MAX_LOFT) it goes out at MAX_LOFT.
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
