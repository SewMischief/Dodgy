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
  // State: position x, y, z and velocity u, v, w. Plain numbers (no arrays) so a shot takes well under a millisecond.
  let x = 0, y = height, z = 0, u = fps * Math.cos(a), v = fps * Math.sin(a), w = 0;
  let t = 0;
  let peak = height;
  const h2 = dt / 2, h6 = dt / 6;
  for (;;) {
    // RK4 on the velocity (drag depends on airspeed only); position follows the same stages.
    let rx = u - wx, ry = v, rz = w - wz, r = Math.sqrt(rx * rx + ry * ry + rz * rz);
    const a1u = -k * r * rx, a1v = -k * r * ry - G, a1w = -k * r * rz;
    const u2 = u + a1u * h2, v2 = v + a1v * h2, w2 = w + a1w * h2;
    rx = u2 - wx; ry = v2; rz = w2 - wz; r = Math.sqrt(rx * rx + ry * ry + rz * rz);
    const a2u = -k * r * rx, a2v = -k * r * ry - G, a2w = -k * r * rz;
    const u3 = u + a2u * h2, v3 = v + a2v * h2, w3 = w + a2w * h2;
    rx = u3 - wx; ry = v3; rz = w3 - wz; r = Math.sqrt(rx * rx + ry * ry + rz * rz);
    const a3u = -k * r * rx, a3v = -k * r * ry - G, a3w = -k * r * rz;
    const u4 = u + a3u * dt, v4 = v + a3v * dt, w4 = w + a3w * dt;
    rx = u4 - wx; ry = v4; rz = w4 - wz; r = Math.sqrt(rx * rx + ry * ry + rz * rz);
    const a4u = -k * r * rx, a4v = -k * r * ry - G, a4w = -k * r * rz;
    const nx = x + h6 * (u + 2 * u2 + 2 * u3 + u4), ny = y + h6 * (v + 2 * v2 + 2 * v3 + v4), nz = z + h6 * (w + 2 * w2 + 2 * w3 + w4);
    const nu = u + h6 * (a1u + 2 * a2u + 2 * a3u + a4u), nv = v + h6 * (a1v + 2 * a2v + 2 * a3v + a4v), nw = w + h6 * (a1w + 2 * a2w + 2 * a3w + a4w);
    if (nx >= dist) {
      const q = (dist - x) / (nx - x);
      const pu = u + q * (nu - u), pv = v + q * (nv - v), pw = w + q * (nw - w);
      return { x: dist, y: y + q * (ny - y), z: z + q * (nz - z), t: t + q * dt, v: Math.sqrt(pu * pu + pv * pv + pw * pw), peak, fall: (Math.atan2(-pv, pu) * 180) / Math.PI };
    }
    if ((ground && ny < 0) || t > 30) return null;
    x = nx; y = ny; z = nz; u = nu; v = nv; w = nw;
    t += dt;
    if (y > peak) peak = y;
    onStep?.({ x, y, z, t, v: Math.sqrt(u * u + v * v + w * w) });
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
