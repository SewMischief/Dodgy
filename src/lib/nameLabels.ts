// Bunker and zone names (Goldy, Dec 18): each can have one name per team's end, and each label can be nudged and turned.
// Side 1 is the name as seen from the left end of the field (x < 75), side 2 from the right end.

/** Which names show: one end's, or both. Unset = both. */
export type NameSide = 1 | 2 | 'all';

/** Where a name label sits: feet from its usual spot, and its turn in degrees (15° steps). */
export interface NameAt {
  dx: number;
  dy: number;
  rot: number;
}

export interface Named {
  name?: string;
  name2?: string;
  nameAt?: NameAt;
}

export const NUDGE_FT = 1;
export const TURN_DEG = 15;
/** Labels stay close to their bunker or zone: "slightly move" (Goldy). */
export const NUDGE_MAX = 12;

/** The name one end of the field uses; an item with only one name uses it from both ends. */
export function nameFor(n: Named, side: 1 | 2): string {
  const a = n.name?.trim() ?? '';
  const b = n.name2?.trim() ?? '';
  return side === 1 ? a || b : b || a;
}

/** The label text for the chosen side: both names on two lines when they differ and both are shown. */
export function labelText(n: Named, side: NameSide | undefined): string {
  if (side === 1 || side === 2) return nameFor(n, side);
  const a = nameFor(n, 1);
  const b = nameFor(n, 2);
  return a === b ? a : `${a}\n${b}`;
}

/** One piece of a drawn label: its text, turn (degrees), and sideways shift along the field (feet). */
export interface LabelPart {
  text: string;
  rot: number;
  dx: number;
}

/** Gap between the two ends' names when Flip shows both (feet from the middle). */
export const FLIP_GAP = 1.6;

/**
 * What a 2D label draws. Flip (Goldy, Dec 18: "so they can be read correctly from each end of the same page") turns
 * each end's name to read upright from that end: side 1 (left end) turned 90°, side 2 turned -90°, side by side.
 */
export function labelParts(n: Named, side: NameSide | undefined, flip: boolean | undefined): LabelPart[] {
  if (!flip) {
    const text = labelText(n, side);
    return text ? [{ text, rot: 0, dx: 0 }] : [];
  }
  const ends: Array<1 | 2> = side === 1 || side === 2 ? [side] : [1, 2];
  return ends
    .map((e) => ({ text: nameFor(n, e), rot: e === 1 ? 90 : -90, dx: ends.length > 1 ? (e === 1 ? -FLIP_GAP : FLIP_GAP) : 0 }))
    .filter((p) => p.text);
}

/** The face of a bunker that looks toward an end: x of its outward direction (field feet), < 0 = toward side 1. */
export const sideFacing = (dirX: number): 1 | 2 => (dirX < 0 ? 1 : 2);

const clamp = (v: number) => Math.max(-NUDGE_MAX, Math.min(NUDGE_MAX, v));

/** Moves a label by whole steps; drops the setting once it is back where it started. */
export function nudge(at: NameAt | undefined, dx: number, dy: number, turn: number): NameAt | undefined {
  const cur = at ?? { dx: 0, dy: 0, rot: 0 };
  const rot = (((cur.rot + turn * TURN_DEG) % 360) + 360) % 360;
  const next = { dx: clamp(cur.dx + dx * NUDGE_FT), dy: clamp(cur.dy + dy * NUDGE_FT), rot };
  return next.dx === 0 && next.dy === 0 && next.rot === 0 ? undefined : next;
}

/** Next in the Show menu's cycle: All, Side 1, Side 2. */
export const nextSide = (s: NameSide | undefined): NameSide => (s === 1 ? 2 : s === 2 ? 'all' : 1);
export const sideLabel = (s: NameSide | undefined) => (s === 1 ? 'Side 1' : s === 2 ? 'Side 2' : 'All');

/** A name label's nudge and turn from a shared file: kept only if it is small and sane. */
export function cleanNameAt(v: unknown): NameAt | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const { dx, dy, rot } = v as Record<string, unknown>;
  const ok = (n: unknown, lim: number): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= lim;
  return ok(dx, NUDGE_MAX) && ok(dy, NUDGE_MAX) && ok(rot, 720) ? { dx, dy, rot: ((rot % 360) + 360) % 360 } : undefined;
}
