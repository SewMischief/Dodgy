// Real shot data for shooting lanes (Goldy's list build A1): the ball's true arc, its speed when it gets there,
// a "might bounce" flag under 100 fps, and the spread a light breeze (0 to 2 mph, any direction) puts on it.
// The spread is worked out beforehand (scripts/lane-spread.ts writes laneSpread.json), so drawing a lane never
// runs the wind shots: it only reads the table.

import { MPH, dragK, fly, aim } from './ballistics.ts';
import SPREAD from './laneSpread.json' with { type: 'json' };

/**
 * The paint a lane or an opp's beam is shot with (Goldy, Dec 16): five steps from the deck's GREEN line (best paint:
 * 3.5 g, .690, 300 fps: the heaviest ball the ASTM F1979 paint standard allows) to its RED line (worst paint: 2.5 g, .680, 270 fps), with the deck's standard 3 g .685 at
 * 290 fps in the middle. Ball and speed only: the air (heat, height, wind) comes from the field's match weather.
 */
export interface Paint {
  name: string;
  grams: number;
  caliber: number;
  fps: number;
  /** Its swatch: the deck's green and red lines at the ends. */
  color: string;
}
export const PAINTS: readonly Paint[] = [
  { name: 'Best', grams: 3.5, caliber: 0.69, fps: 300, color: '#39FF14' },
  { name: 'Good', grams: 3.25, caliber: 0.688, fps: 295, color: '#a6e22e' },
  { name: 'Standard', grams: 3, caliber: 0.685, fps: 290, color: '#ffffff' },
  { name: 'Weak', grams: 2.75, caliber: 0.683, fps: 280, color: '#ff9a3c' },
  { name: 'Worst', grams: 2.5, caliber: 0.68, fps: 270, color: '#FF2A2A' },
];
/** The standard paint's place in PAINTS: what lanes used before there was a choice. */
export const STD_PAINT = 2;
const paintOf = (p: number) => PAINTS[Math.max(0, Math.min(PAINTS.length - 1, Math.round(p)))] ?? PAINTS[STD_PAINT];
/** Drag factor for a paint in standard air (70°F, sea level). */
export const paintK = (p = STD_PAINT) => dragK(paintOf(p));
/** Speed out of the barrel for a paint (290 fps for the standard one). */
export const paintFps = (p = STD_PAINT) => paintOf(p).fps;

/** Under this speed on arrival the ball might bounce instead of breaking (Goldy). Bouncier paint: 130 or 160. */
export const BOUNCE_FPS = 100;
export const BOUNCE_CHOICES = [100, 130, 160] as const;
/** Breeze for the spread: 0 to this many mph, any direction, at random. Real weather comes later (list build A3). */
export const SPREAD_MPH = 2;
/** Points along a lane where the spread is kept: 0 (shooter), 0.1, ... 1 (end). */
export const STATIONS = 10;

export interface Spread {
  /** Feet to either side (the red lines), feet above and below the calm-air arc, at each station 0..STATIONS. */
  side: number[];
  up: number[];
  down: number[];
}

/** Lowest-arc aim that reaches the end of the lane; capped at 30° so very long lanes still get an arc. */
export function laneAim(dist: number, h0: number, h1: number, paint = STD_PAINT, lob = false): number | null {
  if (lob) return lobAim(dist, h0, h1, paint);
  return aim(paintFps(paint), paintK(paint), dist, { target: h1, height: h0, cap: 30 });
}

/** The high-arc aim that comes down on the same spot, or null out of reach. */
function lobAim(dist: number, h0: number, h1: number, paint: number): number | null {
  const high = (deg: number) => fly(paintFps(paint), paintK(paint), deg, dist, { height: h0, ground: false, dt: 2e-3 })?.y ?? -Infinity;
  // The aim that passes highest over the spot parts the flat shots from the lobs.
  let lo = 0, hi = 89;
  for (let i = 0; i < 40; i++) {
    const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3;
    if (high(a) < high(b)) lo = a;
    else hi = b;
  }
  if (high(lo) < h1) return null;
  hi = 89.5;
  for (let i = 0; i < 32; i++) {
    const m = (lo + hi) / 2;
    if (high(m) < h1) hi = m;
    else lo = m;
  }
  return (lo + hi) / 2;
}

/** Little seeded random numbers, so the table comes out the same every time. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/**
 * The spread of a lane: `n` shots, each in its own breeze of 0 to 2 mph from a random direction, aimed the same
 * as in calm air. Keeps the farthest each one lands from the calm arc, at each station. Slow (tens of ms):
 * only the build script runs it.
 */
export function windSpread(dist: number, { h0 = 4, h1 = 3, n = 160, seed = 1, paint = STD_PAINT } = {}): Spread | null {
  const a = laneAim(dist, h0, h1, paint);
  const fps = paintFps(paint), K = paintK(paint);
  if (a === null) return null;
  const calm: number[] = [];
  for (let i = 1; i <= STATIONS; i++) calm.push(fly(fps, K, a, (dist * i) / STATIONS, { height: h0, ground: false })!.y);
  const side = Array(STATIONS + 1).fill(0), up = Array(STATIONS + 1).fill(0), down = Array(STATIONS + 1).fill(0);
  const r = rng(seed);
  for (let s = 0; s < n; s++) {
    const mph = SPREAD_MPH * r();
    const dir = 2 * Math.PI * r();
    const wind = { tail: Math.cos(dir) * mph * MPH, right: Math.sin(dir) * mph * MPH };
    for (let i = 1; i <= STATIONS; i++) {
      const p = fly(fps, K, a, (dist * i) / STATIONS, { height: h0, ground: false, wind })!;
      side[i] = Math.max(side[i], Math.abs(p.z));
      up[i] = Math.max(up[i], p.y - calm[i - 1]);
      down[i] = Math.max(down[i], calm[i - 1] - p.y);
    }
  }
  // To 0.01 ft (1/8 inch): finer doesn't show, and it keeps the five paints' table small.
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return { side: side.map(r2), up: up.map(r2), down: down.map(r2) };
}

interface PaintTable {
  /** Speed on arrival (fps) by lane length. */
  fps: number[];
  /** [side, up, down] at each station, by lane length. */
  spread: number[][][];
}
interface Table {
  step: number;
  first: number;
  /** One table per paint, in PAINTS order. */
  paints: PaintTable[];
}
const T = SPREAD as Table;
const tab = (p: number) => T.paints[Math.max(0, Math.min(T.paints.length - 1, Math.round(p)))] ?? T.paints[STD_PAINT];

/** Spread for a lane of any length, read from the table (in between two lengths, it blends them). */
export function spreadFor(dist: number, paint = STD_PAINT): Spread {
  const P = tab(paint);
  const f = Math.max(0, Math.min(P.fps.length - 1, (dist - T.first) / T.step));
  const i = Math.floor(f), j = Math.min(P.fps.length - 1, i + 1), q = f - i;
  const pick = (c: number) => P.spread[i].map((row, s) => row[c] + (P.spread[j][s][c] - row[c]) * q);
  return { side: pick(0), up: pick(1), down: pick(2) };
}

/** Speed (fps) a lane shot arrives at, by lane length, from the table. Quick enough for a heat map. */
export function arriveFps(dist: number, paint = STD_PAINT): number {
  const P = tab(paint), v0 = paintFps(paint);
  if (dist <= 0) return v0;
  if (dist < T.first) return v0 + ((P.fps[0] - v0) * dist) / T.first;
  const f = Math.min(P.fps.length - 1, (dist - T.first) / T.step);
  const i = Math.floor(f), j = Math.min(P.fps.length - 1, i + 1);
  return P.fps[i] + (P.fps[j] - P.fps[i]) * (f - i);
}

/** Longest lane in a paint's table, ft. Past this the ball is out of reach. */
export const maxLane = (paint = STD_PAINT) => T.first + T.step * (tab(paint).fps.length - 1);

/** Distance (ft) where a lane shot slows to `fps`: where it might start to bounce. */
export function bounceDistance(fps = BOUNCE_FPS, paint = STD_PAINT): number {
  for (let d = 0, end = maxLane(paint); d <= end; d += 0.25) if (arriveFps(d, paint) < fps) return d;
  return Infinity;
}

export interface LanePoint {
  /** 0 at the shooter, 1 at the end of the lane (along the ground). */
  f: number;
  /** Height, ft. */
  y: number;
  /** Speed, fps. */
  v: number;
}
export interface LaneFlight {
  aimDeg: number;
  /** Seconds to the end. */
  time: number;
  /** Speed at the end, fps. */
  fps: number;
  peak: number;
  /** The calm-air arc, about every 2 ft. */
  path: LanePoint[];
  spread: Spread;
}

/** The table holds flat shots only, so a lob is drawn without a spread rather than with a wrong one. */
const still = () => Array<number>(STATIONS + 1).fill(0);
const NO_SPREAD: Spread = { side: still(), up: still(), down: still() };

const cache = new Map<string, LaneFlight | null>();

/**
 * The real flight of a lane shot from h0 ft high to h1 ft high, `dist` ft away, with one of the PAINTS.
 * null if out of reach. Kept, so redraws are free. `lob`: the high way to the same spot.
 */
export function laneFlight(dist: number, h0 = 4, h1 = 3, paint = STD_PAINT, lob = false): LaneFlight | null {
  const key = `${dist.toFixed(1)}|${h0.toFixed(2)}|${h1.toFixed(2)}|${paint}|${+lob}`;
  if (cache.has(key)) return cache.get(key)!;
  let out: LaneFlight | null = null;
  const a = dist > 0.5 && dist <= maxLane(paint) ? laneAim(dist, h0, h1, paint, lob) : null;
  if (a !== null) {
    const v0 = paintFps(paint);
    const path: LanePoint[] = [{ f: 0, y: h0, v: v0 }];
    const every = Math.max(1, dist / 60);
    let next = every;
    const end = fly(v0, paintK(paint), a, dist, {
      height: h0,
      ground: false,
      dt: 1e-3,
      onStep: (p) => {
        if (p.x >= next) {
          path.push({ f: p.x / dist, y: p.y, v: p.v });
          next += every;
        }
      },
    })!;
    path.push({ f: 1, y: end.y, v: end.v });
    out = { aimDeg: a, time: end.t, fps: end.v, peak: end.peak, path, spread: lob ? NO_SPREAD : spreadFor(dist, paint) };
  }
  if (cache.size > 400) cache.clear();
  cache.set(key, out);
  return out;
}

/** Where along the lane (0-1) the ball drops under `bounce` fps, or null if it never does. */
export function slowAt(flight: LaneFlight, bounce = BOUNCE_FPS): number | null {
  const path = flight.path;
  for (let i = 1; i < path.length; i++)
    if (path[i].v < bounce) {
      const p = path[i - 1], q = path[i];
      return p.f + ((q.f - p.f) * (p.v - bounce)) / (p.v - q.v);
    }
  return null;
}
