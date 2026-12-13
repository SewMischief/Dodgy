// The paintball physics deck's ball model (docs/physics-deck, model3.py), ported so the app can work out any shot itself.
// Point mass, quadratic drag, gravity, 3D wind, RK4. Feet, seconds, grams, inches. Pure math, no imports, about 2 KB.
// Matches the deck's published numbers (1-shot-data) to well under the deck's 0.02 inch error limit: see ballistics.test.ts.

export const G = 32.174;
const FT = 0.3048;
/** Drag coefficient fit to the chrono test (3 g .683, 290.52 -> 205.71 fps over 50 ft at 1,000 ft, 70°F). Deck v5.1, C37. */
export const CD = 0.497503;

export interface Air {
  /** °F, default 70. */ tempF?: number;
  /** Height above sea level in ft, default 0. */ elevFt?: number;
  /** Relative humidity 0-1, default 0 (dry air, as the deck). */ rh?: number;
}
export interface Ball {
  /** Grams, default 3. */ grams?: number;
  /** Inches across, default 0.685. */ caliber?: number;
}

/** Air density, kg/m³. */
export function airDensity({ tempF = 70, elevFt = 0, rh = 0 }: Air = {}): number {
  const T = ((tempF - 32) * 5) / 9 + 273.15;
  const P = 101325 * (1 - 2.25577e-5 * elevFt * FT) ** 5.25588;
  const e = rh * 610.94 * Math.exp((17.625 * (T - 273.15)) / (T - 273.15 + 243.04));
  return (P - e) / (287.05 * T) + e / (461.5 * T);
}

/** Drag factor k per foot (a = -k·|v|·v). 3 g .685 at 70°F sea level = 0.0072081. */
export function dragK({ grams = 3, caliber = 0.685 }: Ball = {}, air: Air = {}): number {
  const area = Math.PI * ((caliber * 0.0254) / 2) ** 2;
  return ((airDensity(air) * CD * area) / ((2 * grams) / 1000)) * FT;
}

export interface Wind {
  /** ft/s blowing toward the target (tailwind +, headwind -). */ tail?: number;
  /** ft/s blowing to the shooter's right (+) or left (-). */ right?: number;
}
export const MPH = 5280 / 3600;

export interface ShotPoint {
  /** Downrange ft. */ x: number;
  /** Height ft. */ y: number;
  /** Sideways ft (right +). */ z: number;
  /** Seconds since the shot. */ t: number;
  /** Speed, fps. */ v: number;
}
export interface Arrival extends ShotPoint {
  /** Highest point, ft. */ peak: number;
  /** Angle it falls at (degrees below level). */ fall: number;
}

/**
 * Fly a shot to `dist` ft downrange. Returns where it is when it gets there, or null if it hits the ground first
 * (or stalls, for a lob into a headwind). `onStep` gets every step, for drawing an arc.
 */
export function fly(
  fps: number,
  k: number,
  aimDeg: number,
  dist: number,
  { wind = {}, height = 5, dt = 5e-4, ground = true, onStep }: { wind?: Wind; height?: number; dt?: number; ground?: boolean; onStep?: (p: ShotPoint) => void } = {},
): Arrival | null {
  const wx = wind.tail ?? 0;
  const wz = wind.right ?? 0;
  const a = (aimDeg * Math.PI) / 180;
  let s = [0, height, 0, fps * Math.cos(a), fps * Math.sin(a), 0];
  let t = 0;
  let peak = height;
  const f = (q: number[]) => {
    const rx = q[3] - wx, ry = q[4], rz = q[5] - wz;
    const r = Math.sqrt(rx * rx + ry * ry + rz * rz);
    return [q[3], q[4], q[5], -k * r * rx, -k * r * ry - G, -k * r * rz];
  };
  const add = (q: number[], d: number[], h: number) => q.map((x, i) => x + d[i] * h);
  for (;;) {
    const k1 = f(s), k2 = f(add(s, k1, dt / 2)), k3 = f(add(s, k2, dt / 2)), k4 = f(add(s, k3, dt));
    const n = s.map((x, i) => x + (dt * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])) / 6);
    if (n[0] >= dist) {
      const q = (dist - s[0]) / (n[0] - s[0]);
      const p = s.map((x, i) => x + q * (n[i] - x));
      return { x: dist, y: p[1], z: p[2], t: t + q * dt, v: Math.hypot(p[3], p[4], p[5]), peak, fall: (Math.atan2(-p[4], p[3]) * 180) / Math.PI };
    }
    if ((ground && n[1] < 0) || t > 30) return null;
    s = n;
    t += dt;
    peak = Math.max(peak, s[1]);
    onStep?.({ x: s[0], y: s[1], z: s[2], t, v: Math.hypot(s[3], s[4], s[5]) });
  }
}

/** Lowest-arc aim (degrees) that reaches `target` ft high at `dist` ft. null if it needs more than `cap` degrees. */
export function aim(fps: number, k: number, dist: number, { target = 3.5, height = 5, cap = 15, wind = {} as Wind } = {}): number | null {
  const h = (deg: number) => fly(fps, k, deg, dist, { wind, height, ground: false })?.y ?? -Infinity;
  if (h(cap) < target) return null;
  let lo = -20, hi = cap;
  for (let i = 0; i < 32; i++) {
    const m = (lo + hi) / 2;
    if (h(m) < target) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

/** Energy in ft·lb. */
export const energy = (grams: number, fps: number) => 0.5 * (grams / 1000) * (fps * FT) ** 2 * 0.737562;

export interface ShotAsk extends Ball, Air {
  /** Target distance, ft. */ dist: number;
  /** Speed out of the barrel, default 290 fps (the deck's standard). */ fps?: number;
  /** Shooting height, default 5 ft. */ height?: number;
  /** Target height, default 3.5 ft (crouched player). */ target?: number;
  wind?: Wind;
}
export interface Shot extends Arrival {
  aimDeg: number;
  k: number;
  /** Energy on arrival, ft·lb. */ energy: number;
  /** Inches high (+) or low (-) of the target, and right (+) or left (-), when aimed for calm air and the wind then blows. */
  upIn: number;
  rightIn: number;
}

/** One aimed shot, the way the deck does it: aimed for calm air, then any wind blows. null if out of reach (over 15°). */
export function shot({ dist, fps = 290, height = 5, target = 3.5, wind, grams = 3, caliber = 0.685, ...air }: ShotAsk): Shot | null {
  const k = dragK({ grams, caliber }, air);
  const a = aim(fps, k, dist, { target, height });
  if (a === null) return null;
  const r = fly(fps, k, a, dist, { wind, height, ground: false });
  if (!r) return null;
  return { ...r, aimDeg: a, k, energy: energy(grams, r.v), upIn: (r.y - target) * 12, rightIn: r.z * 12 };
}
