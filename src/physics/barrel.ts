// The barrel simulator's math (Goldy's list, Dec 17): set a barrel's height, tilt, and paint, and see where a string
// of shots spreads. Every ball is flown with the deck's model (ballistics.ts); nothing here is a drawn-on curve.
//
// How far balls stray is MEASURED, not guessed: Skroch, "Paintball Scatter" (2005, skroch.org), 20 shots a trial off a
// tripod at 74.5 ft. Its average miss from the middle of the group was 5.0 in at best, 7.0 in for the middle trial,
// and 9.8 in at worst. Each ball also gets the lanes' light breeze (0 to 2 mph, any direction).

import { MPH, fly } from './ballistics.ts';
import { SPREAD_MPH, STD_PAINT, paintFps, paintK } from './lanes.ts';

const TEST_FT = 74.5;
/** Average miss (inches at 74.5 ft) to the bell curve's width in radians: a round bell's average miss is 1.2533 widths. */
const strayFor = (avgMissIn: number) => avgMissIn / Math.sqrt(Math.PI / 2) / 12 / TEST_FT;

export const SPREADS = [
  { name: 'Tight', missIn: 5.0 },
  { name: 'Normal', missIn: 7.0 },
  { name: 'Loose', missIn: 9.8 },
] as const;

/** 95 of 100 shots in a round bell curve land within this many widths of the middle. */
const IN_95 = 2.4477;
/** Feet between the kept points of a ball's path. */
export const STEP = 3;

/** Points along a path: [feet out, feet up, feet to the right]. */
export type Path = Array<[number, number, number]>;
export interface Barrel {
  /** Height of the barrel tip, ft. */ height: number;
  /** Degrees above level. */ tilt: number;
  /** Place in PAINTS. */ paint: number;
  /** Place in SPREADS. */ spread: number;
}
export interface BarrelShots {
  /** The calm, dead-straight shot, down to the ground. */
  center: Path;
  /** Each ball's own path (the first `keep` of them), down to the ground. */
  balls: Path[];
  /** Around the 95% edge: `RIM` paths, going around from the right side. */
  rim: Path[];
  /** Feet out where the center shot lands. */
  lands: number;
}
export const RIM = 24;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** One ball's path, kept every STEP ft, and followed below the ground when `through` is set. */
function trace(b: Barrel, tilt: number, turn: number, wind: { tail: number; right: number }, out: number, through: boolean): Path {
  const path: Path = [[0, b.height, 0]];
  const s = Math.sin(turn), c = Math.cos(turn);
  let next = STEP, px = 0, py = b.height, pz = 0, done = false;
  fly(paintFps(b.paint), paintK(b.paint), tilt, out + STEP, {
    height: b.height,
    ground: !through,
    dt: 2e-3,
    wind,
    onStep: (p) => {
      if (done) return;
      while (p.x >= next && next <= out) {
        const q = (next - px) / (p.x - px), z = pz + (p.z - pz) * q;
        path.push([next * c - z * s, py + (p.y - py) * q, next * s + z * c]);
        next += STEP;
      }
      px = p.x, py = p.y, pz = p.z;
    },
  });
  if (!through) path.push([px * c - pz * s, 0, px * s + pz * c]);
  return path;
}

const kept = new Map<string, BarrelShots>();

/** Flies `n` shots from the barrel. The same setup always gives the same shots; kept, so turning or moving is free. */
export function barrelShots(b: Barrel, n = 240, keep = 60): BarrelShots {
  const key = [b.height.toFixed(2), b.tilt.toFixed(1), b.paint, b.spread, n, keep].join('|');
  const had = kept.get(key);
  if (had) return had;
  const calm = { tail: 0, right: 0 };
  const center = trace(b, b.tilt, 0, calm, 400, false);
  const lands = center[center.length - 1][0];
  const r = rng(7);
  const bell = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());
  const w = strayFor(SPREADS[b.spread].missIn);
  const far = Math.floor(lands / STEP) * STEP;
  const stations = Math.floor(lands / STEP) + 1;
  const up: number[][] = Array.from({ length: stations }, () => []), side: number[][] = Array.from({ length: stations }, () => []);
  const balls: Path[] = [];
  for (let i = 0; i < n; i++) {
    const tilt = b.tilt + (bell() * w * 180) / Math.PI, turn = bell() * w;
    const mph = SPREAD_MPH * r() * MPH, dir = 2 * Math.PI * r();
    const wind = { tail: Math.cos(dir) * mph, right: Math.sin(dir) * mph };
    const p = trace(b, tilt, turn, wind, far, true);
    for (let k = 0; k < stations && k < p.length; k++) up[k].push(p[k][1]), side[k].push(p[k][2]);
    if (i < keep) balls.push(trace(b, tilt, turn, wind, 400, false));
  }
  const width = (v: number[], mid: number) => Math.sqrt(v.reduce((t, x) => t + (x - mid) ** 2, 0) / Math.max(1, v.length)) * IN_95;
  const rim: Path[] = [];
  const ups = up.map((v, k) => width(v, center[k][1])), sides = side.map((v) => width(v, 0));
  for (let a = 0; a < RIM; a++) {
    const t = (a / RIM) * 2 * Math.PI;
    rim.push(ups.map((u, k) => [k * STEP, center[k][1] + Math.sin(t) * u, Math.cos(t) * sides[k]]));
  }
  const out = { center, balls, rim, lands };
  if (kept.size > 60) kept.clear();
  kept.set(key, out);
  return out;
}

/** How wide the 95% edge is, side to side, at `ft` out (0 past where the paint lands). */
export function widthAt(s: BarrelShots, ft: number): number {
  const k = Math.round(ft / STEP);
  return k < s.rim[0].length ? 2 * s.rim[0][k][2] : 0;
}
export const defaultBarrel = (height: number): Barrel => ({ height, tilt: 2, paint: STD_PAINT, spread: 1 });
