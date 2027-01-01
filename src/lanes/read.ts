// What one shot did, in numbers and plain words, for the card while you shoot and for the slide.

/** A spot the ball passed: field x and y, height (ft), speed (fps), and time since it left the barrel (s). */
export type PathPoint = [x: number, y: number, z: number, v: number, t: number];

/** Who a shot was for: where they stand, how tall they are right now, and whether they're crouched. */
export interface Body {
  x: number;
  y: number;
  top: number;
  low: boolean;
}

export interface Flown {
  /** From the barrel on. */
  path: PathPoint[];
  /** Where the crosshair was looking from, and how far up (radians). */
  eye: [number, number, number];
  pitch: number;
  /** How far up the barrel pointed (radians), and the way it pointed along the ground. */
  up: number;
  ux: number;
  uy: number;
}

export type End = 'hit' | 'bunker' | 'ground' | 'out';
export type Word = 'Hit' | 'High' | 'Low' | 'Left' | 'Right' | 'Short' | 'Bunker' | 'Turf' | 'Out';

export interface Reading extends Flown {
  word: Word;
  /** Where the numbers are for: the hit, where it went by them, or where it landed. */
  at: PathPoint;
  /** It got as far as the opp, so the aim can be told from their body. */
  reached: boolean;
  who?: Body;
  /** Feet along the ground. */
  dist: number;
  /** Inches under the barrel's straight line, and under the crosshair. */
  drop: number;
  under: number;
  /** Heights there of the barrel's line and of the crosshair, ft. */
  line: number;
  cross: number;
}

/** Half a player's width, ft. */
const WIDE = 0.95;
/** The middle of the chest: what every aim in words is for. */
const CHEST = { up: 4.2, low: 1.95 };

export const alongOf = (f: Flown) => (x: number, y: number) => (x - f.path[0][0]) * f.ux + (y - f.path[0][1]) * f.uy;

export function readShot(f: Flown, end: End, who?: Body): Reading {
  const along = alongOf(f);
  const last = f.path[f.path.length - 1];
  const far = who ? along(who.x, who.y) : Infinity;
  let at = last;
  let word: Word = end === 'hit' ? 'Hit' : end === 'bunker' ? 'Bunker' : end === 'out' ? 'Out' : who ? 'Short' : 'Turf';
  const past = end !== 'hit' && !!who && along(last[0], last[1]) >= far;
  if (past) {
    const i = Math.max(1, f.path.findIndex((q) => along(q[0], q[1]) >= far));
    const a = f.path[i - 1], b = f.path[i];
    const k = (far - along(a[0], a[1])) / (along(b[0], b[1]) - along(a[0], a[1]) || 1);
    at = a.map((v, j) => v + (b[j] - v) * k) as PathPoint;
    const side = (at[1] - who.y) * f.ux - (at[0] - who.x) * f.uy;
    // Over them, or past one side. Paint only counts on what you see of them, so it can also slip by an arm or between the legs.
    const over = at[2] > who.top;
    word = Math.abs(side) > (over ? WIDE : 0.25) ? (side > 0 ? 'Right' : 'Left') : over || at[2] > who.top / 2 ? 'High' : 'Low';
  }
  const dist = along(at[0], at[1]);
  const line = f.path[0][2] + Math.tan(f.up) * dist;
  const cross = f.eye[2] + Math.tan(f.pitch) * Math.hypot(at[0] - f.eye[0], at[1] - f.eye[1]);
  return { ...f, word, at, reached: end === 'hit' || past, who, dist, line, cross, drop: (line - at[2]) * 12, under: (cross - at[2]) * 12 };
}

/** A height on somebody, in words. */
export function partAt(z: number, b: Pick<Body, 'top' | 'low'>): string {
  const f = z / b.top;
  if (f > 1.01) return (z - b.top > 3 ? Math.round(z - b.top) + ' ft' : Math.max(1, Math.round((z - b.top) * 12)) + ' in') + ' over their head';
  if (b.low) return f > 0.9 ? 'the top of the mask' : f > 0.72 ? 'the mask' : f > 0.34 ? 'the chest' : 'the legs';
  return f > 0.93 ? 'the top of the mask' : f > 0.84 ? 'the mask' : f > 0.77 ? 'the neck' : f > 0.56 ? 'the chest' : f > 0.44 ? 'the belt' : f > 0.2 ? 'the legs' : 'the feet';
}

/** Lobbed: the crosshair is far up in the sky, so it can't say where to aim. */
export const isLob = (r: Pick<Flown, 'up'>) => r.up > 0.6;

/** Where to put the crosshair for the chest, from this same spot. */
export const aimFor = (r: Reading) => (r.reached && r.who && !isLob(r) ? partAt((r.who.low ? CHEST.low : CHEST.up) + r.under / 12, r.who) : '');

/** Inches, or feet once it's 10 ft or more. */
export const length = (v: number) => (Math.abs(v) >= 120 ? Math.round(v / 12) + ' ft' : (Math.abs(v) < 9.95 ? v.toFixed(1) : Math.round(v)) + ' in');

/** The four big numbers. */
export const numbersOf = (r: Reading): Array<[value: string, name: string]> => [
  [Math.round(r.dist) + ' ft', 'Distance'],
  [length(r.drop), 'Drop'],
  [r.at[4].toFixed(2) + ' s', 'Flight'],
  [Math.round(r.at[3]) + ' fps', r.word === 'Hit' ? 'At the hit' : 'Out there'],
];

/** One line on how it went, and what to do about it. */
export function sayShot(r: Reading): string {
  const lob = isLob(r);
  if (!r.reached || !r.who) return `${r.word === 'Bunker' ? 'It hit a bunker' : r.word === 'Out' ? 'It left the field' : r.word === 'Short' ? 'Short, it hit the turf' : 'It hit the turf'}. ${lob ? 'That was a lob.' : `Paint dropped ${length(r.under)} under the crosshair.`}`;
  const part = partAt(r.at[2], r.who);
  if (lob) return r.word === 'Hit' ? `Hit ${part}, with a lob.` : `${r.word}. The lob passed ${part.includes('over') ? '' : 'at '}${part}.`;
  const aim = `For the chest, put the crosshair on ${aimFor(r)}.`;
  if (r.word !== 'Hit') return `${r.word}. ${aim}`;
  return part === 'the chest' ? `Hit the chest. The crosshair was on ${partAt(r.cross, r.who)}.` : `Hit ${part}. ${aim}`;
}
