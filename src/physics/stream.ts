// A stream of paint frozen in time (Goldy, Dec 27): where each ball of a 10.4 balls a second string is, at the moment
// the first one gets to the target. The gaps shrink on the way as the balls slow down.
import { STD_PAINT, paintFps, paintK } from './lanes.ts';

export const BALLS_PER_SEC = 10.4;
/** Half an oval's length, ft: kept this clear of the shooter's dot and of a bounce's corner. */
export const OVAL_HALF = 0.85;

/**
 * Feet from the barrel to each ball, the farthest first. Straight-line flight with the deck's drag, which matches the
 * full model to about a foot on lanes up to 150 ft.
 */
export function streamBalls(dist: number, paint = STD_PAINT): number[] {
  const k = paintK(paint), kv = k * paintFps(paint);
  const out: number[] = [];
  for (let t = (Math.exp(k * dist) - 1) / kv; t > 0; t -= 1 / BALLS_PER_SEC) out.push(Math.log(1 + kv * t) / k);
  return out;
}

export interface Ball {
  /** Where it is, in the path's own coordinates. */ at: number[];
  /** Which way the path runs there (length 1). */ dir: number[];
}

/**
 * The stream's balls on a drawn path (2D or 3D points). `tip`: feet back from the end the first ball is drawn, so it
 * stays inside an arrow head. `slow`: the part of the way (0-1) after which a lane is dotted; only the first ball, in
 * the head, is drawn past it, since dots have no line to hold an oval. The speed lost in a bounce was never measured, so none is taken off there.
 */
export function ballsOn(path: number[][], paint = STD_PAINT, tip = 0, slow = 1): Ball[] {
  const run = [0];
  for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(...path[i].map((v, c) => v - path[i - 1][c])));
  const all = run[run.length - 1];
  // Corners sharp enough that an oval across one would stick out of the line.
  const corners = run.filter((_, i) => {
    if (i === 0 || i === run.length - 1) return false;
    const a = path[i].map((v, c) => v - path[i - 1][c]), b = path[i + 1].map((v, c) => v - path[i][c]);
    return a.reduce((s, v, c) => s + v * b[c], 0) < 0.98 * Math.hypot(...a) * Math.hypot(...b);
  });
  const out: Ball[] = [];
  for (const d of streamBalls(all, paint)) {
    if (d < all - 1e-6 && d + OVAL_HALF > all * slow) continue;
    let s = Math.min(d, all - tip);
    for (const c of corners) if (Math.abs(s - c) < OVAL_HALF) s = s < c ? c - OVAL_HALF : c + OVAL_HALF;
    // One that has only just left the barrel would sit on the shooter's dot.
    if (s < 2 * OVAL_HALF || s > all) continue;
    let i = 1;
    while (i < run.length - 1 && run[i] < s) i++;
    const len = run[i] - run[i - 1] || 1, q = (s - run[i - 1]) / len;
    out.push({ at: path[i].map((v, c) => path[i - 1][c] + (v - path[i - 1][c]) * q), dir: path[i].map((v, c) => (v - path[i - 1][c]) / len) });
  }
  return out;
}

/** The ovals' color: the line's own (#rrggbb), half way to white. */
export const ballColor = (hex: string) => '#' + [1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) + 255) / 2).toString(16).padStart(2, '0')).join('');
