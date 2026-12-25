// The shot simulator's math (Goldy's list, Dec 17): pick where the shot starts and what it's aimed at, its speed, and
// its paint, and see where a string of shots spreads. Every ball is flown with the deck's model (ballistics.ts); nothing here is a drawn-on curve.
//
// How far balls stray is MEASURED, not guessed: Skroch, "Paintball Scatter" (2005, skroch.org), 20 shots a trial off a
// tripod at 74.5 ft. Its average miss from the middle of the group was 5.0 in at best, 7.0 in for the middle trial,
// and 9.8 in at worst. Each ball also gets the lanes' light breeze (0 to 2 mph, any direction).

import { MPH, aim, fly } from './ballistics.ts';
import { SPREAD_MPH, paintFps, paintK } from './lanes.ts';

const TEST_FT = 74.5;
/** Average miss (inches at 74.5 ft) to the bell curve's width in radians: a round bell's average miss is 1.2533 widths. */
export const strayFor = (avgMissIn: number) => avgMissIn / Math.sqrt(Math.PI / 2) / 12 / TEST_FT;

export const SPREADS = [
  { name: 'Tight', missIn: 5.0 },
  { name: 'Medium', missIn: 7.0 },
  { name: 'Loose', missIn: 9.8 },
] as const;

/** 95 of 100 shots in a round bell curve land within this many widths of the middle. */
const IN_95 = 2.4477;
/** Feet between the kept points of a ball's path. */
export const STEP = 3;

/** Points along a path: [feet out, feet up, feet to the right]. */
export type Path = Array<[number, number, number]>;
/** How a shot leaves: worked out by `aimShot`. */
export interface Launch {
  /** Barrel height, ft. */ height: number;
  /** Degrees above level. */ tilt: number;
  /** Speed out of the barrel. */ fps: number;
  /** Place in PAINTS (the ball's weight and size). */ paint: number;
  /** Place in SPREADS. */ spread: number;
}
/** A shot set up on the field: where it starts, what it's aimed at (field feet and feet up), its speed, and its spread. */
export interface ShotSim {
  x: number;
  y: number;
  /** Barrel height, ft. */ height: number;
  tx: number;
  ty: number;
  /** Height of the target, ft. */ th: number;
  /** Speed picked by hand, for one paint. Another paint starts from its own speed. */ fps?: { paint: number; v: number };
  spread: number;
}
/** 300 fps is the most the paint standard allows (ASTM F1979). */
export const FPS_MIN = 200, FPS_MAX = 300;
export const simFps = (s: ShotSim, paint: number) => (s.fps?.paint === paint ? s.fps.v : paintFps(paint));

/** The lowest arc that reaches the target. `reaches` is false when it's too far: then it's the 30° lob lanes stop at. */
export function aimShot(s: ShotSim, paint: number): Launch & { dist: number; dir: number; reaches: boolean } {
  const dist = Math.hypot(s.tx - s.x, s.ty - s.y);
  const fps = simFps(s, paint);
  const t = aim(fps, paintK(paint), Math.max(1, dist), { target: s.th, height: s.height, cap: 30 });
  return { height: s.height, tilt: t ?? 30, fps, paint, spread: s.spread, dist, dir: (Math.atan2(s.ty - s.y, s.tx - s.x) * 180) / Math.PI, reaches: t !== null };
}

export interface SimShots {
  /** The calm, dead-straight shot, down to the ground. */
  center: Path;
  /** Each ball's own path (the first `keep` of them), going on below the ground. */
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

/** One ball's path, kept every STEP ft out to `out`, followed below the ground unless `ground` stops it there. */
function trace(b: Launch, tilt: number, turn: number, wind: { tail: number; right: number }, out: number, ground = false): Path {
  const path: Path = [[0, b.height, 0]];
  const s = Math.sin(turn), c = Math.cos(turn);
  let next = STEP, px = 0, py = b.height, pz = 0;
  fly(b.fps, paintK(b.paint), tilt, out + STEP, {
    height: b.height,
    ground,
    dt: 2e-3,
    wind,
    onStep: (p) => {
      while (p.x >= next && next <= out) {
        const q = (next - px) / (p.x - px), z = pz + (p.z - pz) * q;
        path.push([next * c - z * s, py + (p.y - py) * q, next * s + z * c]);
        next += STEP;
      }
      px = p.x, py = p.y, pz = p.z;
    },
  });
  if (ground) path.push([px * c - pz * s, 0, px * s + pz * c]);
  return path;
}

const kept = new Map<string, SimShots>();

/** Flies `n` shots from the barrel. The same setup always gives the same shots; kept, so turning or moving is free. */
export function simShots(b: Launch, n = 240, keep = 60): SimShots {
  const key = [b.height.toFixed(2), b.tilt.toFixed(3), b.fps, b.paint, b.spread, n, keep].join('|');
  const had = kept.get(key);
  if (had) return had;
  const calm = { tail: 0, right: 0 };
  const center = trace(b, b.tilt, 0, calm, 400, true);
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
    // The balls that get drawn are followed past the middle shot's landing, until the ground is sure to stop them.
    const p = trace(b, tilt, turn, wind, i < keep ? far * 1.5 + 30 : far);
    for (let k = 0; k < stations && k < p.length; k++) up[k].push(p[k][1]), side[k].push(p[k][2]);
    if (i < keep) balls.push(p);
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

/** What counts as hitting the target: a standing player there, 20 inches wide and 5'10" tall. */
const BODY_HALF = 10 / 12, BODY_TOP = 70 / 12;
/** Feet a ball may stop short and still count, so a target set on a bunker's face isn't missed by rounding. */
const SHORT_OK = 0.25;

/**
 * Where a ball crosses the target's spot (feet up, feet to the right), or null when it misses: stopped before it got
 * there (`stopped` = feet out), wide, over the head, or into the ground. A target above head height counts 10 inches over it.
 */
export function crossesTarget(path: Path, stopped: number, dist: number, th: number): [number, number] | null {
  if (stopped < dist - SHORT_OK) return null;
  const i = path.findIndex((p) => p[0] >= dist);
  if (i < 0) return null;
  const q = path[i], p = path[Math.max(0, i - 1)];
  const f = q[0] > p[0] ? (dist - p[0]) / (q[0] - p[0]) : 0;
  const y = p[1] + (q[1] - p[1]) * f, z = p[2] + (q[2] - p[2]) * f;
  return Math.abs(z) <= BODY_HALF && y > 0 && y <= Math.max(BODY_TOP, th + BODY_HALF) ? [y, z] : null;
}

/** How many of the drawn balls hit the target. */
export interface SimHits {
  hit: number;
  of: number;
}

/** How wide the 95% edge is, side to side, at `ft` out (0 past where the paint lands). */
export function widthAt(s: SimShots, ft: number): number {
  const f = ft / STEP, i = Math.floor(f), side = s.rim[0];
  if (ft < 0 || i + 1 >= side.length) return 0;
  return 2 * (side[i][2] + (side[i + 1][2] - side[i][2]) * (f - i));
}
