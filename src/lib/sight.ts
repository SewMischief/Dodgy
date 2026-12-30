/**
 * Opps (Goldy's list item A2): up to five people stood on the field, each looking one way with a set
 * view width. Turned on, each one lights what it can see like a flashlight, so you can walk the field from
 * the other side and know what that spot sees and what it can't. Bunkers block the view.
 *
 * This file is pure math (no three.js, no React) so it can be tested on its own.
 * Field feet: x along the length, y across the width. Angles are in degrees, 0 = +x, 90 = +y.
 */

import { between, hull } from './blockShape.ts';

export type OppPose = 'standing' | 'kneeling' | 'prone';

export interface Opp {
  id: string;
  x: number;
  y: number;
  /** Which way they look, in degrees (0 = toward +x on the field). */
  dir: number;
  /** How wide they see, in degrees (the whole cone, edge to edge). */
  width: number;
  pose: OppPose;
  /** The flashlight: on shows what they see. */
  on: boolean;
  /** Their color on the field and the minimap. */
  color: string;
}

export const MAX_OPPS = 5;
export const OPP_WIDTHS = [60, 90, 120] as const;
/** Colors to pick from (Goldy: each player can have their own), bright enough on every theme's field. New opps take the first free one. */
export const OPP_COLORS = ['#ffd84a', '#ff6bd6', '#4ae0ff', '#8cff5a', '#ff9a3c', '#b18cff', '#ff4d4d', '#ffffff'];
/** How far the view reaches, in feet (past the far corner of a 150 by 120 field). */
export const SIGHT_RANGE = 200;

/** A free color for a new opp: the first slot color no one is using. */
export function freeColor(list: Opp[]): string {
  const used = new Set(list.map((w) => w.color));
  return OPP_COLORS.find((c) => !used.has(c)) ?? OPP_COLORS[list.length % OPP_COLORS.length];
}

/**
 * The ground inside their view: a wedge from their feet, as wide as their view width. Near or far doesn't
 * matter (Goldy: "if they can see you, they can see you"), only the side-to-side angle and the bunkers.
 * Returns a closed outline (x, y pairs) in field feet. `_eye` is kept for callers; the wedge doesn't use it.
 */
export function coneOutline(w: Pick<Opp, 'x' | 'y' | 'dir' | 'width'>, _eye: number, range = SIGHT_RANGE, steps = 24): number[] {
  const half = ((Math.min(w.width, 170) / 2) * Math.PI) / 180;
  const dir = (w.dir * Math.PI) / 180;
  const out = [w.x, w.y];
  for (let i = 0; i <= steps; i++) {
    const a = dir - half + (2 * half * i) / steps;
    out.push(w.x + Math.cos(a) * range, w.y + Math.sin(a) * range);
  }
  return out;
}

export interface SightBlocker {
  /** The bunker's outline on the field (x, y pairs). */
  outline: number[];
  /** Its height in feet. */
  height: number;
  /**
   * A slice of a real 3D shape (blockShape.ts): `outline` is how it stands at `from` feet up, `top` at `height`, with straight
   * sides between them. Neither has dents. Without these, it's a straight block from the ground to `height`.
   */
  top?: number[];
  from?: number;
}

/** The sides of a slice: each one's direction out, and how far out it is at the bottom and at the top. */
const sides = new WeakMap<SightBlocker, number[][]>();
function sidesOf(b: SightBlocker): number[][] {
  let l = sides.get(b);
  if (l) return l;
  l = [];
  const far = (o: number[], x: number, y: number) => {
    let d = -Infinity;
    for (let i = 0; i < o.length; i += 2) d = Math.max(d, o[i] * x + o[i + 1] * y);
    return d;
  };
  for (const o of [b.outline, b.top!])
    for (let i = 0, n = o.length, j = n - 2; i < n; j = i, i += 2) {
      const x = o[i + 1] - o[j + 1], y = o[j] - o[i], d = Math.hypot(x, y);
      if (d > 1e-9) l.push([x / d, y / d, far(b.outline, x / d, y / d), far(b.top!, x / d, y / d)]);
    }
  sides.set(b, l);
  return l;
}

/** How far along (0 to 1) a straight line, heights included, first meets a slice, 0 if it starts inside, or null. */
export function meets(b: SightBlocker, x0: number, y0: number, h0: number, x1: number, y1: number, h1: number): number | null {
  const from = b.from ?? 0, tall = b.height - from, dx = x1 - x0, dy = y1 - y0;
  // How far up the slice the line is, at its start and per length.
  const f = (h0 - from) / tall, df = (h1 - h0) / tall;
  let a = 0, z = 1;
  // Keeps the part of the line where p + q * t is 0 or less.
  const keep = (p: number, q: number) => {
    if (Math.abs(q) < 1e-12) return p <= 0;
    if (q > 0) z = Math.min(z, -p / q);
    else a = Math.max(a, -p / q);
    return a <= z;
  };
  if (!keep(-f, -df) || !keep(f - 1, df)) return null;
  for (const [x, y, low, high] of sidesOf(b)) if (!keep(x0 * x + y0 * y - low - (high - low) * f, dx * x + dy * y - (high - low) * df)) return null;
  return a;
}

const FAR = 200;
/** What a slice hides from an eye, `up` feet off the ground: its shadow on that level, in one piece with no dents, or null. */
function shadow(b: SightBlocker, x: number, y: number, eye: number, up: number): number[] | null {
  const from = b.from ?? 0;
  // Only the part between the two heights can come between them.
  const low = Math.max(from, Math.min(eye, up)), high = Math.min(b.height, Math.max(eye, up));
  if (low > high) return null;
  const p: number[] = [];
  const cast = (h: number, k: number) => {
    const o = between(b.outline, b.top!, (h - from) / (b.height - from));
    for (let i = 0; i < o.length; i += 2) p.push(x + (o[i] - x) * k, y + (o[i + 1] - y) * k);
  };
  // As many times farther from the eye as the shadow falls. Level with the eye, it never lands.
  const times = (h: number) => (Math.abs(h - eye) < 1e-6 ? FAR : Math.min(FAR, (up - eye) / (h - eye)));
  if (Math.abs(up - eye) < 1e-6) cast(low, 1);
  else cast(low, times(low));
  cast(high, times(high));
  return hull(p);
}
const within = (b: SightBlocker, x: number, y: number) => inside(b.outline, x, y) || (!!b.top && inside(b.top, x, y));

/**
 * Ground hidden from an eye at (x, y) and `eye` feet up: each bunker casts a "shadow" away from the eye, like a
 * lamp at the eye would. A bunker as tall as the eye or taller hides everything behind it; a shorter one hides
 * only a stretch behind it. Returns pieces (x, y pairs), in groups wound the same way so one fill covers each group's union:
 * many small fills are far quicker than one with everything in it.
 * With `up`, it's where something `up` feet off the ground is hidden instead (your head, say), by the same rule as
 * seesPoint. Eyes lower than that look up over a bunker, so it hides only what's far enough behind it.
 */
export function hiddenPieces(at: { x: number; y: number; dir?: number; width?: number }, eye: number, blockers: SightBlocker[], range = SIGHT_RANGE, up = 0): number[][][] {
  const out: number[][][] = [];
  // Facing a way with a set view width: bunkers wholly outside the view can't hide anything in it.
  const half = at.width !== undefined && at.dir !== undefined ? ((Math.min(at.width, 170) / 2 + 2) * Math.PI) / 180 : Math.PI;
  const fx = Math.cos(((at.dir ?? 0) * Math.PI) / 180);
  const fy = Math.sin(((at.dir ?? 0) * Math.PI) / 180);
  const inView = (o: number[]) => {
    if (half >= Math.PI) return true;
    for (let i = 0; i < o.length; i += 2) {
      const dx = o[i] - at.x, dy = o[i + 1] - at.y;
      const d = Math.hypot(dx, dy);
      if (d < 3 || Math.acos(Math.max(-1, Math.min(1, (dx * fx + dy * fy) / d))) <= half) return true;
    }
    return false;
  };
  for (const b of blockers) {
    const o0 = b.outline;
    const n = o0.length / 2;
    if (n < 3 || (!b.top && b.height < 0.3) || b.height < Math.min(eye, up)) continue;
    if (b.top) {
      const p = within(b, at.x, at.y) || !(inView(b.outline) || inView(b.top)) ? null : shadow(b, at.x, at.y, eye, up);
      if (p) out.push([p]);
      continue;
    }
    if (inside(o0, at.x, at.y) || !inView(o0)) continue;
    const o = wind(o0.slice());
    // Where the shadow of the bunker's top edge starts and ends, as multiples of the edge's distance to the eye.
    const from = b.height < up ? (up - eye) / (b.height - eye) : 1;
    const reach = b.height >= eye - (up ? 0 : 0.01) ? Infinity : (eye - up) / (eye - b.height);
    if (!(from < range)) continue;
    const cast = (px: number, py: number, reach: number): [number, number] => {
      const dx = px - at.x;
      const dy = py - at.y;
      const d = Math.hypot(dx, dy) || 1;
      const to = Math.min(range, d * reach);
      return [at.x + (dx / d) * to, at.y + (dy / d) * to];
    };
    // With no dents, all it hides is one piece: from where the shadow starts to where it ends.
    if (dentless(o)) {
      const p = from === 1 ? o.slice() : [];
      for (let i = 0; i < n; i++) {
        if (from !== 1) p.push(...cast(o[i * 2], o[i * 2 + 1], from));
        p.push(...cast(o[i * 2], o[i * 2 + 1], reach));
      }
      out.push([hull(p)]);
      continue;
    }
    const group = from === 1 ? [o] : [];
    out.push(group);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = o[i * 2], ay = o[i * 2 + 1], bx = o[j * 2], by = o[j * 2 + 1];
      // A bunker taller than the eye: its own outline plus its far sides cast out cover all it hides, so the
      // sides facing the eye are skipped. (A shorter one needs every side.)
      if (from === 1 && reach === Infinity && (bx - ax) * (at.y - ay) - (by - ay) * (at.x - ax) < 0) continue;
      const [cx, cy] = cast(bx, by, reach);
      const [dx, dy] = cast(ax, ay, reach);
      const q = from === 1 ? [ax, ay, bx, by, cx, cy, dx, dy] : [...cast(ax, ay, from), ...cast(bx, by, from), cx, cy, dx, dy];
      if (Math.abs(area(q)) < 0.01) continue;
      group.push(wind(q));
    }
  }
  return out;
}

/** The same pieces in one list. */
export const hiddenGround = (...a: Parameters<typeof hiddenPieces>): number[][] => hiddenPieces(...a).flat();

/** True when the ground spot (px, py) can be seen: inside the cone and not hidden by a bunker. */
export function canSee(w: Opp, eye: number, blockers: SightBlocker[], px: number, py: number): boolean {
  if (!inside(coneOutline(w, eye), px, py)) return false;
  return !hiddenGround(w, eye, blockers).some((p) => inside(p, px, py));
}

function area(p: number[]): number {
  let a = 0;
  const n = p.length / 2;
  for (let k = 0; k < n; k++) a += p[k * 2] * p[((k + 1) % n) * 2 + 1] - p[((k + 1) % n) * 2] * p[k * 2 + 1];
  return a / 2;
}

/** Whether an outline wound the positive way only ever turns one way. */
function dentless(p: number[]): boolean {
  const n = p.length;
  for (let i = 0; i < n; i += 2) {
    const a = (i + 2) % n, b = (i + 4) % n;
    if ((p[a] - p[i]) * (p[b + 1] - p[a + 1]) - (p[a + 1] - p[i + 1]) * (p[b] - p[a]) < -1e-6) return false;
  }
  return true;
}

function wind(p: number[]): number[] {
  if (area(p) >= 0) return p;
  const r: number[] = [];
  for (let k = p.length / 2 - 1; k >= 0; k--) r.push(p[k * 2], p[k * 2 + 1]);
  return r;
}

function inside(o: number[], x: number, y: number): boolean {
  let hit = false;
  const n = o.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = o[i * 2], yi = o[i * 2 + 1], xj = o[j * 2], yj = o[j * 2 + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** How far along (0 to 1) the line from (x0, y0) to (x1, y1) first meets an outline, 0 if it starts inside, or null. */
export function crosses(o: number[], x0: number, y0: number, x1: number, y1: number): number | null {
  if (inside(o, x0, y0)) return 0;
  const dx = x1 - x0, dy = y1 - y0, n = o.length / 2;
  let best: number | null = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ex = o[j * 2] - o[i * 2], ey = o[j * 2 + 1] - o[i * 2 + 1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const qx = o[i * 2] - x0, qy = o[i * 2 + 1] - y0;
    const t = (qx * ey - qy * ex) / den, u = (qx * dy - qy * dx) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && (best === null || t < best)) best = t;
  }
  return best;
}

// ---- Kept on this device, per field ----

const key = (layoutId: string) => `dodgy:opps:${layoutId}`;

export function loadOpps(layoutId: string): Opp[] {
  try {
    const raw = localStorage.getItem(key(layoutId));
    const list = raw ? (JSON.parse(raw) as Opp[]) : [];
    return Array.isArray(list) ? list.filter((w) => w && Number.isFinite(w.x) && Number.isFinite(w.y)).slice(0, MAX_OPPS) : [];
  } catch {
    return [];
  }
}

export function saveOpps(layoutId: string, list: Opp[]) {
  try {
    if (list.length) localStorage.setItem(key(layoutId), JSON.stringify(list));
    else localStorage.removeItem(key(layoutId));
  } catch {
    /* private mode: just don't remember */
  }
}

// ---- The beam: their view drawn in the air ----

/**
 * How far an opp can see level at eye height in one direction (degrees), in feet: to the first bunker as tall
 * as their eyes, or to the edge of the field. Shorter bunkers don't stop it (they're seen over).
 */
export function beamReach(at: { x: number; y: number }, dirDeg: number, eye: number, blockers: SightBlocker[], length = 150, width = 120): number {
  const a = (dirDeg * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  // To the field's edge first.
  let best = Infinity;
  if (dx > 1e-9) best = Math.min(best, (length - at.x) / dx);
  if (dx < -1e-9) best = Math.min(best, -at.x / dx);
  if (dy > 1e-9) best = Math.min(best, (width - at.y) / dy);
  if (dy < -1e-9) best = Math.min(best, -at.y / dy);
  if (!Number.isFinite(best) || best < 0) best = 0;
  for (const b of blockers) {
    if (b.height < eye) continue;
    if (b.top) {
      const t = within(b, at.x, at.y) ? null : meets(b, at.x, at.y, eye, at.x + dx * best, at.y + dy * best, eye);
      if (t !== null) best *= t;
      continue;
    }
    const o = b.outline;
    const n = o.length / 2;
    if (inside(o, at.x, at.y)) continue;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ex = o[j * 2] - o[i * 2];
      const ey = o[j * 2 + 1] - o[i * 2 + 1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const qx = o[i * 2] - at.x;
      const qy = o[i * 2 + 1] - at.y;
      const t = (qx * ey - qy * ex) / den;
      const u = (qx * dy - qy * dx) / den;
      if (t > 0 && u >= 0 && u <= 1 && t < best) best = t;
    }
  }
  return best;
}

// ---- Can they see you? ----

/**
 * True when an opp sees the spot (px, py) at height ph (feet): it's within their view width side to side (they
 * look up and down freely, so near or far doesn't matter), and the straight line from their eyes to it passes
 * over every bunker on the way (a paintball's line, so if they see it they can shoot at it).
 */
export function seesPoint(w: Pick<Opp, 'x' | 'y' | 'dir' | 'width'>, eye: number, blockers: SightBlocker[], px: number, py: number, ph: number): boolean {
  const dx = px - w.x;
  const dy = py - w.y;
  const dz = ph - eye;
  const flat = Math.hypot(dx, dy);
  if (flat < 0.5) return true;
  const a = (w.dir * Math.PI) / 180;
  const half = ((Math.min(w.width, 170) / 2) * Math.PI) / 180;
  if ((dx * Math.cos(a) + dy * Math.sin(a)) / flat < Math.cos(half) - 1e-9) return false;
  for (const b of blockers) {
    if (b.top) {
      if (!within(b, w.x, w.y) && !within(b, px, py) && meets(b, w.x, w.y, eye, px, py, ph) !== null) return false;
      continue;
    }
    const o = b.outline;
    const n = o.length / 2;
    // Standing inside a bunker's outline (theirs or yours) doesn't count it.
    if (inside(o, w.x, w.y) || inside(o, px, py)) continue;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ex = o[j * 2] - o[i * 2];
      const ey = o[j * 2 + 1] - o[i * 2 + 1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const qx = o[i * 2] - w.x;
      const qy = o[i * 2 + 1] - w.y;
      const t = (qx * ey - qy * ex) / den;
      const u = (qx * dy - qy * dx) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1 && eye + dz * t <= b.height) return false;
    }
  }
  return true;
}

/** Whether a camera this far from an opp's 3D post, and this far up, is in it. From in there its color covers the view. */
export const inPost = (eye: number, away: number, up: number) => away < 1.25 && up < eye + 3.5;

/** How far up the body is judged, as a share of the eyes' height. */
export const BODY_UP = 0.55;

export type SeenState = 'seen' | 'head' | 'hidden';

/** What an opp sees of a player standing at (px, py) with eyes at `head` feet: all of them, only their head, or nothing. */
export function seenState(w: Pick<Opp, 'x' | 'y' | 'dir' | 'width'>, eye: number, blockers: SightBlocker[], px: number, py: number, head: number): SeenState {
  const top = seesPoint(w, eye, blockers, px, py, head);
  const body = seesPoint(w, eye, blockers, px, py, head * BODY_UP);
  return body ? 'seen' : top ? 'head' : 'hidden';
}
