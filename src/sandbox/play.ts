// Sandbox play mode: a player you steer, "lanes from here", and timed breakout drills.
// All math is in field feet (x along the 150 ft length, y across the 120 ft width), same as the 2D map.
import type { Solid } from '../lib/collide';
import type { BunkerType, PlacedBunker } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { typeById } from '../lib/library';

/** Running speeds in feet per second (a full push on the stick). Roughly real paintball pace. */
export const RUN_SPEED = 14;
export const SPRINT_SPEED = 22;
export const CROUCH_SPEED = 6;
export const PRONE_SPEED = 2.5;
/** Past this push on the stick you sprint. */
export const SPRINT_PUSH = 0.92;

/** The stick is dynamic: a small push walks, more push runs, all the way out sprints. */
export function stickSpeed(push: number, pose: 'stand' | 'crouch' | 'prone'): number {
  if (push < 0.08) return 0;
  const t = Math.min(1, (push - 0.08) / 0.8);
  const ease = t * t * (3 - 2 * t) * 0.85 + t * 0.15; // smooth start, steady middle
  if (pose === 'prone') return 0.6 + ease * (PRONE_SPEED - 0.6);
  if (pose === 'crouch') return 1 + ease * (CROUCH_SPEED - 1);
  if (push >= SPRINT_PUSH) return SPRINT_SPEED;
  return 2 + ease * (RUN_SPEED - 2);
}

/** Height of a shot when it has gone `dist` feet across the ground, fired at `elev` radians. -Infinity if it falls short. */
function heightAt(elev: number, dist: number): number {
  let x = 0;
  let y = 0;
  let vx = BALL_SPEED * Math.cos(elev);
  let vy = BALL_SPEED * Math.sin(elev);
  const h = 0.004;
  for (let i = 0; i < 1500; i++) {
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

/**
 * The launch angle (radians above flat) that lands a shot `dist` feet away and `rise` feet higher (negative = lower).
 * Paintballs arc, so this aims a little up. Past the marker's reach it lobs as far as it can.
 */
export function aimElevation(dist: number, rise: number): number {
  let lo = Math.atan2(rise, dist) - 0.05;
  let hi = 0.6;
  if (heightAt(hi, dist) < rise) return 0.45; // out of reach: a long lob
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (heightAt(mid, dist) < rise) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
/** How close to a bunker counts as "in" it, in feet from its edge. */
export const IN_BUNKER = 2.5;
/** Paintball speed (about 280 ft/s at the barrel) and gravity, feet and seconds. */
export const BALL_SPEED = 280;
export const GRAVITY = 32.2;
/** Air drag on a 0.68 caliber paintball (a = -DRAG·|v|·v, per foot). Slows it to about 150 ft/s after 100 ft. */
export const DRAG = 0.0063;
/** Shots per second while Shoot is held. */
export const FIRE_RATE = 8;
export const MAX_TARGETS = 3;
/** A target is a round face 2 ft across (this radius), its center this high by default, in feet. */
export const TARGET_R = 1;
export const TARGET_Y = 4;
/** Target height (center) can be set from this to that, in half-foot steps. */
export const TARGET_Y_MIN = 1.5;
export const TARGET_Y_MAX = 7;
/** Number of rays for the lanes fan. More is smoother but slower; 180 is plenty on an iPad. */
export const LANE_RAYS = 180;

/** A bunker's outline in field feet (polygon points or a circle). */
export interface Outline {
  pts?: number[];
  cx: number;
  cy: number;
  r?: number;
  height: number;
}

/** Turns the solids into world-space outlines once, so rays are cheap to cast. */
export function outlines(solids: Solid[]): Outline[] {
  return solids.map((s) => {
    const c = Math.cos(s.rot);
    const sn = Math.sin(s.rot);
    if (s.fp.kind === 'circle') return { cx: s.x, cy: s.y, r: s.fp.r, height: s.height };
    const p = s.fp.pts;
    const pts: number[] = [];
    for (let i = 0; i < p.length; i += 2) {
      const lx = p[i];
      const ly = s.flip ? -p[i + 1] : p[i + 1];
      pts.push(s.x + c * lx - sn * ly, s.y + sn * lx + c * ly);
    }
    return { pts, cx: s.x, cy: s.y, height: s.height };
  });
}

/** Distance along the ray to the field edge. */
function toEdge(px: number, py: number, dx: number, dy: number): number {
  let t = Infinity;
  if (dx > 1e-9) t = Math.min(t, (FIELD_LENGTH - px) / dx);
  if (dx < -1e-9) t = Math.min(t, -px / dx);
  if (dy > 1e-9) t = Math.min(t, (FIELD_WIDTH - py) / dy);
  if (dy < -1e-9) t = Math.min(t, -py / dy);
  return Math.max(0, t);
}

/** How far a ray goes from a spot before it hits the field edge or a bunker taller than `low` feet. */
export function rayDist(px: number, py: number, dx: number, dy: number, low: number, shapes: Outline[], edge = true): number {
  let t = edge ? toEdge(px, py, dx, dy) : Infinity;
  for (const o of shapes) {
    if (o.height <= low) continue;
    if (o.r !== undefined) {
      const fx = px - o.cx;
      const fy = py - o.cy;
      const b = fx * dx + fy * dy;
      const c = fx * fx + fy * fy - o.r * o.r;
      if (c < 0) continue; // standing inside: ignore it
      const disc = b * b - c;
      if (disc < 0) continue;
      const hit = -b - Math.sqrt(disc);
      if (hit > 0 && hit < t) t = hit;
    } else if (o.pts) {
      const p = o.pts;
      const n = p.length / 2;
      for (let k = 0, j = n - 1; k < n; j = k++) {
        const ax = p[j * 2], ay = p[j * 2 + 1];
        const ex = p[k * 2] - ax, ey = p[k * 2 + 1] - ay;
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        const wx = ax - px, wy = ay - py;
        const hit = (wx * ey - wy * ex) / den;
        const u = (wx * dy - wy * dx) / den;
        if (hit > 0.05 && u >= 0 && u <= 1 && hit < t) t = hit;
      }
    }
  }
  return t;
}

/**
 * "Lanes from here": how far you can see and shoot in every direction from a spot, at gun height.
 * Bunkers shorter than the gun don't block. Fills `out` with the rim of the fan (x, y pairs, LANE_RAYS of them).
 */
export function castLanes(px: number, py: number, gun: number, shapes: Outline[], out: Float32Array): Float32Array {
  const blockers = shapes.filter((o) => o.height > gun);
  for (let i = 0; i < LANE_RAYS; i++) {
    const a = (i / LANE_RAYS) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const t = rayDist(px, py, dx, dy, gun, blockers);
    out[i * 2] = px + dx * t;
    out[i * 2 + 1] = py + dy * t;
  }
  return out;
}

/** True when a point (field feet, height in feet) is inside a bunker. */
export function inBunker(px: number, py: number, h: number, shapes: Outline[]): boolean {
  for (const o of shapes) {
    if (h > o.height) continue;
    if (o.r !== undefined) {
      if (Math.hypot(px - o.cx, py - o.cy) < o.r) return true;
      continue;
    }
    const p = o.pts!;
    const n = p.length / 2;
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = p[j * 2], ay = p[j * 2 + 1], bx = p[i * 2], by = p[i * 2 + 1];
      if ((by > py) !== (ay > py) && px < ((ax - bx) * (py - by)) / (ay - by) + bx) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

// ---- Shooting drill: targets and reps, saved per field on this iPad ----

export interface Target {
  x: number;
  y: number;
}

export interface Rep {
  id: string;
  at: number;
  /** Seconds from the first shot to the last target down. */
  secs: number;
  shots: number;
  hits: number;
  targets: number;
}

const REPS = 'dodgy:shooting:';
const TARGETS = 'dodgy:targets:';
const TARGET_HEIGHT = 'dodgy:targetHeight:';
const MAX_REPS = 60;

function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage full: keep going without saving */
  }
}

export const loadReps = (layoutId: string): Rep[] => load(REPS + layoutId, []);
export const saveReps = (layoutId: string, reps: Rep[]) => save(REPS + layoutId, reps.slice(-MAX_REPS));
export const loadTargets = (layoutId: string): Target[] => load(TARGETS + layoutId, []);
export const saveTargets = (layoutId: string, t: Target[]) => save(TARGETS + layoutId, t);
/** How high the targets' centers stand on this layout, in feet. */
export const loadTargetHeight = (layoutId: string): number => {
  const h = load(TARGET_HEIGHT + layoutId, TARGET_Y);
  return typeof h === 'number' && h >= TARGET_Y_MIN && h <= TARGET_Y_MAX ? h : TARGET_Y;
};
export const saveTargetHeight = (layoutId: string, h: number) => save(TARGET_HEIGHT + layoutId, h);

// ---- Breakout drill ----

/** Distance from a spot to a bunker's edge (0 when inside). */
function distTo(px: number, py: number, o: Outline): number {
  if (o.r !== undefined) return Math.max(0, Math.hypot(px - o.cx, py - o.cy) - o.r);
  const p = o.pts!;
  const n = p.length / 2;
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = p[j * 2], ay = p[j * 2 + 1], bx = p[i * 2], by = p[i * 2 + 1];
    if ((by > py) !== (ay > py) && px < ((ax - bx) * (py - by)) / (ay - by) + bx) inside = !inside;
    const ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1)));
    best = Math.min(best, Math.hypot(px - (ax + ex * t), py - (ay + ey * t)));
  }
  return inside ? 0 : best;
}

/** The bunker you're tucked into (index into the layout's bunkers), or -1. */
export function bunkerAt(px: number, py: number, shapes: Outline[]): number {
  let best = -1;
  let bestD = IN_BUNKER;
  shapes.forEach((o, i) => {
    const d = distTo(px, py, o);
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** A name for a bunker: its own name, else its type and where it sits. */
export function bunkerLabel(b: PlacedBunker, lib: BunkerType[]): string {
  if (b.name) return b.name;
  const t = typeById(lib, b.typeId);
  const side = b.y < FIELD_WIDTH / 3 ? 'top' : b.y > (FIELD_WIDTH * 2) / 3 ? 'bottom' : 'middle';
  return `${t?.name ?? 'Bunker'} (${side}, ${Math.round(b.x)} ft)`;
}

export interface BreakRep {
  id: string;
  at: number;
  /** Seconds from leaving the start box to tucking in. */
  secs: number;
  /** Where the rep ended. */
  to: string;
  /** The route, field feet, sampled about 5 times a second. */
  route: number[];
}

export const loadBreakReps = (layoutId: string): BreakRep[] => load('dodgy:drills:' + layoutId, []);
export const saveBreakReps = (layoutId: string, reps: BreakRep[]) => save('dodgy:drills:' + layoutId, reps.slice(-MAX_REPS));

/** Start box spot for the side of the field you're nearest. */
export function startBox(nearX: number, boxDepth: number): { x: number; y: number; yaw: number } {
  // Touching the front of the start box. In 3D, facing +x (down the field) is yaw -π/2; facing -x is +π/2.
  const x = boxDepth + 1.5;
  return nearX < FIELD_LENGTH / 2 ? { x, y: FIELD_WIDTH / 2, yaw: -Math.PI / 2 } : { x: FIELD_LENGTH - x, y: FIELD_WIDTH / 2, yaw: Math.PI / 2 };
}
