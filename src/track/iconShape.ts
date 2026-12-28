// Shapes for the 2D player icon (Goldy's picks, Dec 12 2026: I, K, N, AB, Z, and AN).
// Everything is drawn pointing right (0 degrees) at a circle radius of 30; the icon scales and rotates it.

export const R = 30;
/** Point length from the center, about 2.07 times the radius. */
const L = 62;
/** Half-angle where the straight point sides touch the circle. */
const H = Math.acos(R / L);

type V = [number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k];
const len = (a: V) => Math.hypot(a[0], a[1]);
const pol = (deg: number, d: number): V => [d * Math.cos(deg), d * Math.sin(deg)];

// The upper side runs from where it leaves the circle to the tip. The lower side is its mirror.
const A1 = pol(-H, R);
const TIP: V = [L, 0];
const U1: V = [(TIP[0] - A1[0]) / len([TIP[0] - A1[0], TIP[1] - A1[1]]), (TIP[1] - A1[1]) / len([TIP[0] - A1[0], TIP[1] - A1[1]])];
/** Outward normal of the upper side (away from the center line). */
const N1: V = [U1[1], -U1[0]];
/** Sine of the angle between each side and the center line. */
const SIN_HALF = Math.abs(U1[1]);

const mirror = (pts: V[]): V[] => pts.map(([x, y]) => [x, -y] as V);
const flat = (pts: V[]) => pts.flatMap((p) => p);

/** Where the line p0 + s*u meets a circle of radius rr around the center, nearest to `near`. */
function hitCircle(p0: V, u: V, rr: number, near: V): V {
  const b = 2 * (p0[0] * u[0] + p0[1] * u[1]);
  const c = p0[0] * p0[0] + p0[1] * p0[1] - rr * rr;
  const d = Math.sqrt(Math.max(0, b * b - 4 * c));
  const s1 = (-b + d) / 2;
  const s2 = (-b - d) / 2;
  const q1 = add(p0, u, s1);
  const q2 = add(p0, u, s2);
  return Math.hypot(q1[0] - near[0], q1[1] - near[1]) <= Math.hypot(q2[0] - near[0], q2[1] - near[1]) ? q1 : q2;
}

/** Points along a circle around the center, from angle a0 to a1 (the short way). */
function arc(rr: number, a0: number, a1: number, n = 12): V[] {
  let b = a1;
  while (b - a0 > Math.PI) b -= 2 * Math.PI;
  while (a0 - b > Math.PI) b += 2 * Math.PI;
  const out: V[] = [];
  for (let k = 0; k <= n; k++) out.push(pol(a0 + ((b - a0) * k) / n, rr));
  return out;
}
const ang = (p: V) => Math.atan2(p[1], p[0]);

/** The point: two straight sides from the circle to the tip (closed with the circle behind it). */
export const POINT: number[] = flat([A1, TIP, [A1[0], -A1[1]]]);

/**
 * The black arrow set into the point: sides parallel to the point's sides, `gap` inside them, and a
 * rear cut along a circle around the center (radius `rear`), so it hugs the round part of the icon.
 */
function insetArrow(gap: number, rear: number): number[] {
  const p0 = add(A1, N1, -gap);
  const vx: V = [L - gap / SIN_HALF, 0];
  const s1 = hitCircle(p0, U1, rear, vx);
  const s2: V = [s1[0], -s1[1]];
  return flat([s1, vx, s2, ...arc(rear, ang(s2), ang(s1)).slice(1, -1)]);
}
/** Full-strength arrow (pick I: rear filled out to the circle). */
export const ARROW = insetArrow(5.5, R + 0.5);
/** The weaker side of a 60/40 split: a smaller arrow drawn as a thin outline (pick AB). */
export const ARROW_40 = insetArrow(6.2, R + 2.4 + 5.0);

/**
 * One "shooting" chevron (pick Z): a band `w` wide whose center line sits `off` outside the point's
 * sides, legs `arm` long, the tip rounded, and the leg ends cut along a circle around the center.
 */
function chevron(off: number, w: number, arm: number): number[] {
  const c: V = [L + off / SIN_HALF, 0];
  const end = add(c, U1, -arm);
  const rk = len(end);
  const outerP = add(A1, N1, off + w / 2);
  const innerP = add(A1, N1, off - w / 2);
  const o1 = hitCircle(outerP, U1, rk, end);
  const i1 = hitCircle(innerP, U1, rk, end);
  const iv: V = [L + (off - w / 2) / SIN_HALF, 0];
  // Round tip: half circle of radius w/2 around the center-line vertex, from the upper leg's outer edge to the lower's.
  const a0 = Math.atan2(N1[1], N1[0]);
  const tip: V[] = [];
  for (let k = 0; k <= 8; k++) tip.push(pol(a0 + ((-2 * a0) * k) / 8, w / 2).map((v, i) => v + c[i]) as V);
  const upperOuter = [o1];
  const lowerOuter = mirror([o1]);
  const lowerInner = mirror([i1]);
  return flat([
    ...upperOuter,
    ...tip,
    ...lowerOuter,
    ...arc(rk, ang(lowerOuter[0]), ang(lowerInner[0]), 3).slice(1, -1),
    ...lowerInner,
    iv,
    i1,
    ...arc(rk, ang(i1), ang(o1), 3).slice(1, -1),
  ]);
}
const CAP = 7.5;
/** Inner chevron: medium weight with longer legs. Outer: as thin as the outline. */
export const CHEVRONS = [chevron(CAP, 3.7, 30), chevron(CAP * 2, 2.4, 25)];

/** Outline: 4.8 wide under the fill, with 1.6 of fill-colored stroke on top, leaves a 1.6 black edge. */
export const OUTLINE = 4.8;
export const FILL_EDGE = 1.6;

/** How a player splits their attention between two lanes. L/R = the strong side, as they face up field. */
export type Split = '50' | '80L' | '80R' | '60L' | '60R';
export const SPLITS: Array<{ v: Split | undefined; label: string }> = [
  { v: undefined, label: 'One way' },
  { v: '50', label: '50/50' },
  { v: '80L', label: '80/20 left' },
  { v: '80R', label: '80/20 right' },
  { v: '60L', label: '60/40 left' },
  { v: '60R', label: '60/40 right' },
];

/** Switch points sit 37.5 degrees each side of straight up field (75 apart, pick K). */
export const SPREAD = 37.5;

export interface IconPlan {
  /** Full-strength points, in degrees (0 = right, y down). */
  solid: number[];
  /** The weaker side of a split. */
  weak?: { deg: number; opacity: number; arrow: boolean };
  shooting: boolean;
}

/**
 * Which points to draw. `face` is the known facing in radians (unset = unknown), `upField` the
 * direction toward the far end in degrees. A split always uses the two fixed angles around up field.
 */
export function iconPlan(face: number | undefined, upField: number, split?: Split, shooting = false): IconPlan {
  if (split) {
    // On screen y points down, so a player's left is 90 degrees counterclockwise of where they face.
    const left = upField - SPREAD;
    const right = upField + SPREAD;
    if (split === '50') return { solid: [left, right], shooting: false };
    const strongLeft = split.endsWith('L');
    const weak = { deg: strongLeft ? right : left, opacity: split.startsWith('8') ? 0.3 : 0.65, arrow: split.startsWith('6') };
    return { solid: [strongLeft ? left : right], weak, shooting: false };
  }
  if (face === undefined) return { solid: [], shooting: false };
  return { solid: [(face * 180) / Math.PI], shooting };
}

/** Name shown under the icon: the roster's display name, else a "nickname", else the last name. */
export function iconName(name: string, display?: string): string {
  if (display?.trim()) return display.trim();
  const nick = name.match(/"([^"]+)"/);
  if (nick) return nick[1].trim();
  const words = name.replace(/"[^"]*"/g, ' ').trim().split(/\s+/).filter(Boolean);
  while (words.length > 1 && /^(jr|sr|ii|iii|iv)\.?$/i.test(words[words.length - 1])) words.pop();
  return words[words.length - 1] ?? '';
}
