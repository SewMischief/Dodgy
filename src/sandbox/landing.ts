// Where paint will land in Play: a pretend shot, flown with the same math as a real one but no spread. Pure math with no
// Three.js, so it can be tested on its own. Scene feet and seconds.
import { DRAG, GRAVITY, hitBody, type Capsule } from './shot.ts';

export interface Vec {
  x: number;
  y: number;
  z: number;
}
/** Someone on the field, and how fast they're going across the ground. */
export interface Mover {
  c: Capsule;
  vx: number;
  vz: number;
}
export interface Landing extends Vec {
  /** 'opp' hits someone, 'solid' a bunker, net, or the ground, 'air' passes the spot you're aiming at. */
  on: 'opp' | 'solid' | 'air';
  /** Feet from the barrel, across the ground. */
  dist: number;
}

/** Seconds per step: about 2 ft of flight, so a whole shot is under 100 checks. */
const STEP = 0.0075;
/** A paintball is down or gone by now. */
const MAX_T = 3;

const moved = (m: Mover, t: number): Capsule => ({ ...m.c, ax: m.c.ax + m.vx * t, bx: m.c.bx + m.vx * t, az: m.c.az + m.vz * t, bz: m.c.bz + m.vz * t });

/**
 * Flies a shot from `gun` at velocity `v`. `solid(from, to)` says how far along a short stretch (0 to 1) it hits
 * something, or -1. People are where they'll be when the paint gets there. It stops `past` feet out.
 */
export function landing(gun: Vec, v: Vec, solid: (a: Vec, b: Vec) => number, people: Mover[], past: number): Landing {
  let p = { ...gun };
  let { x: vx, y: vy, z: vz } = v;
  const out = (q: Vec, on: Landing['on']): Landing => ({ ...q, on, dist: Math.hypot(q.x - gun.x, q.z - gun.z) });
  for (let t = 0; t < MAX_T; t += STEP) {
    const k = 1 - DRAG * Math.hypot(vx, vy, vz) * STEP;
    vx *= k;
    vy = vy * k - GRAVITY * STEP;
    vz *= k;
    const q = { x: p.x + vx * STEP, y: p.y + vy * STEP, z: p.z + vz * STEP };
    const at = (f: number) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f });
    let f = solid(p, q);
    let on: Landing['on'] = 'solid';
    if (f < 0 && q.y <= 0) f = p.y / (p.y - q.y);
    for (const m of people) {
      const h = hitBody(p.x, p.y, p.z, q.x, q.y, q.z, moved(m, t));
      if (h >= 0 && (f < 0 || h < f)) (f = h), (on = 'opp');
    }
    if (f >= 0) return out(at(f), on);
    p = q;
    if (Math.hypot(p.x - gun.x, p.z - gun.z) >= past) break;
  }
  return out(p, 'air');
}
