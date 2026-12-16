// Real shot data for shooting lanes (Goldy's list build A1): the ball's true arc, its speed when it gets there,
// a "might bounce" flag under 100 fps, and the spread a light breeze (0 to 2 mph, any direction) puts on it.
// The spread is worked out beforehand (scripts/lane-spread.ts writes laneSpread.json), so drawing a lane never
// runs the wind shots: it only reads the table.

import { MPH, dragK, fly, aim } from './ballistics.ts';
import SPREAD from './laneSpread.json' with { type: 'json' };

/** Speed out of the barrel for lanes: the deck's standard 290 fps, 3 g .685 ball, 70°F, sea level. */
export const LANE_FPS = 290;
/** Under this speed on arrival the ball might bounce instead of breaking (Goldy). Bouncier paint: 130 or 160. */
export const BOUNCE_FPS = 100;
export const BOUNCE_CHOICES = [100, 130, 160] as const;
/** Breeze for the spread: 0 to this many mph, any direction, at random. Real weather comes later (list build A3). */
export const SPREAD_MPH = 2;
/** Points along a lane where the spread is kept: 0 (shooter), 0.1, ... 1 (end). */
export const STATIONS = 10;

const K = dragK();

export interface Spread {
  /** Feet to either side (the red lines), feet above and below the calm-air arc, at each station 0..STATIONS. */
  side: number[];
  up: number[];
  down: number[];
}

/** Lowest-arc aim that reaches the end of the lane; capped at 30° so very long lanes still get an arc. */
export function laneAim(dist: number, h0: number, h1: number): number | null {
  return aim(LANE_FPS, K, dist, { target: h1, height: h0, cap: 30 });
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
export function windSpread(dist: number, { h0 = 4, h1 = 3, n = 160, seed = 1 } = {}): Spread | null {
  const a = laneAim(dist, h0, h1);
  if (a === null) return null;
  const calm: number[] = [];
  for (let i = 1; i <= STATIONS; i++) calm.push(fly(LANE_FPS, K, a, (dist * i) / STATIONS, { height: h0, ground: false })!.y);
  const side = Array(STATIONS + 1).fill(0), up = Array(STATIONS + 1).fill(0), down = Array(STATIONS + 1).fill(0);
  const r = rng(seed);
  for (let s = 0; s < n; s++) {
    const mph = SPREAD_MPH * r();
    const dir = 2 * Math.PI * r();
    const wind = { tail: Math.cos(dir) * mph * MPH, right: Math.sin(dir) * mph * MPH };
    for (let i = 1; i <= STATIONS; i++) {
      const p = fly(LANE_FPS, K, a, (dist * i) / STATIONS, { height: h0, ground: false, wind })!;
      side[i] = Math.max(side[i], Math.abs(p.z));
      up[i] = Math.max(up[i], p.y - calm[i - 1]);
      down[i] = Math.max(down[i], calm[i - 1] - p.y);
    }
  }
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  return { side: side.map(r3), up: up.map(r3), down: down.map(r3) };
}

interface Table {
  step: number;
  first: number;
  /** Speed on arrival (fps) by lane length. */
  fps: number[];
  /** [side, up, down] at each station, by lane length. */
  spread: number[][][];
}
const T = SPREAD as Table;

/** Spread for a lane of any length, read from the table (in between two lengths, it blends them). */
export function spreadFor(dist: number): Spread {
  const f = Math.max(0, Math.min(T.fps.length - 1, (dist - T.first) / T.step));
  const i = Math.floor(f), j = Math.min(T.fps.length - 1, i + 1), q = f - i;
  const pick = (c: number) => T.spread[i].map((row, s) => row[c] + (T.spread[j][s][c] - row[c]) * q);
  return { side: pick(0), up: pick(1), down: pick(2) };
}

/** Speed (fps) a lane shot arrives at, by lane length, from the table. Quick enough for a heat map. */
export function arriveFps(dist: number): number {
  if (dist <= 0) return LANE_FPS;
  if (dist < T.first) return LANE_FPS + ((T.fps[0] - LANE_FPS) * dist) / T.first;
  const f = Math.min(T.fps.length - 1, (dist - T.first) / T.step);
  const i = Math.floor(f), j = Math.min(T.fps.length - 1, i + 1);
  return T.fps[i] + (T.fps[j] - T.fps[i]) * (f - i);
}

/** Longest lane in the table, ft. Past this the ball is out of reach. */
export const MAX_LANE = T.first + T.step * (T.fps.length - 1);

/** Distance (ft) where a lane shot slows to `fps`: where it might start to bounce. */
export function bounceDistance(fps = BOUNCE_FPS): number {
  for (let d = 0; d <= MAX_LANE; d += 0.25) if (arriveFps(d) < fps) return d;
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

const cache = new Map<string, LaneFlight | null>();

/** The real flight of a lane shot from h0 ft high to h1 ft high, `dist` ft away. null if out of reach. Kept, so redraws are free. */
export function laneFlight(dist: number, h0 = 4, h1 = 3): LaneFlight | null {
  const key = `${dist.toFixed(1)}|${h0.toFixed(2)}|${h1.toFixed(2)}`;
  if (cache.has(key)) return cache.get(key)!;
  let out: LaneFlight | null = null;
  const a = dist > 0.5 && dist <= MAX_LANE ? laneAim(dist, h0, h1) : null;
  if (a !== null) {
    const path: LanePoint[] = [{ f: 0, y: h0, v: LANE_FPS }];
    const every = Math.max(1, dist / 60);
    let next = every;
    const end = fly(LANE_FPS, K, a, dist, {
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
    out = { aimDeg: a, time: end.t, fps: end.v, peak: end.peak, path, spread: spreadFor(dist) };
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
