// The start of a point: where the five spots are on the start box, which way each body is turned there, and how they stand with the marker on the box
// (Goldy, Jan 1, 2027: "The 1/5 spots usually are on the side of the start box/bunker, with bodies turned to the sides, and face looking downfield. It's kinda like
// that for the 2/4 spots too, pointed 45* outboard."). AC worked out the spots and the poses. Feet, from your own end and across the field.
import { DEEP, startBoxes } from '../lib/startBoxes.ts';
import type { Layout } from '../lib/types';
type Pt = [number, number];

/** Seconds from the fly-in to the buzzer: quiet at first, then 3, 2, 1. */
export const COUNT = 5;
/** What the count says with this much of it gone: 4 is the quiet part, and 0 is go. */
export const countAt = (t: number) => Math.min(4, Math.max(0, Math.ceil(COUNT - t - 1e-6)));
/** How long it takes them to come off the box into their run. */
export const INTO = 0.38;

const SPOTS: Pt[] = [[1.05, 54.98], [3.9, 57.25], [3.68, 60], [3.92, 62.75], [1.05, 65.18]];
/** Which spots a team of this many takes. */
export const spotsFor = (players: number) => [[2], [1, 3], [1, 2, 3], [0, 1, 3, 4], [0, 1, 2, 3, 4]][players - 1];
const atEnds = (side: number, spot: number): Pt => (side ? [150 - SPOTS[4 - spot][0], 120 - SPOTS[4 - spot][1]] : [...SPOTS[spot]]);

/* A layout's own start boxes (a 1v1 one's are moved in, src/lib/startBoxes.ts). Everything in the game that's about an end of the field asks here. With the boxes at the ends, nothing
   moves and nothing shrinks, to the last digit. */
let moved: Pt[] = [[0, 0], [0, 0]];
/** How long it is from back line to back line, next to a normal layout. */
export let SCALE = 1;
/** The game says which layout it's on. */
export function setBoxes(l: Pick<Layout, 'startBoxes'>) {
  const { left, right } = startBoxes(l);
  moved = l.startBoxes ? [[left.x - DEEP / 2, left.y - 60], [right.x - (150 - DEEP / 2), right.y - 60]] : [[0, 0], [0, 0]];
  SCALE = l.startBoxes ? (right.x - left.x + DEEP) / 150 : 1;
}
/** Straight out from a side's start box, this many feet from its back edge. */
export const boxAt = (side: number, feet = 4): Pt => [(side ? 150 - feet : feet) + moved[side][0], 60 + moved[side][1]];
/** How far up the field from a side's own back line, in feet. */
export const fromBox = (side: number, x: number) => (side ? 150 - x + moved[1][0] : x - moved[0][0]);
/** A spot on a normal layout, on this one: a smaller layout is a normal one shrunk. */
export const fit = (x: number, y: number): Pt => (SCALE === 1 ? [x, y] : [boxAt(0, 0)[0] + x * SCALE, boxAt(0)[1] + (y - 60) * SCALE]);
/** And back: how far up a normal layout someone at x would be, from their own end. */
export const upField = (side: number, x: number) => fromBox(side, x) / SCALE;
/** The same across the field: where y would be on a normal layout. */
export const across = (y: number) => (SCALE === 1 ? y : 60 + (y - boxAt(0)[1]) / SCALE);

/** Spot 0 to 4, in order across the field, on your own box or theirs. Theirs is yours turned around. */
export const spotAt = (side: number, spot: number): Pt => atEnds(side, spot).map((v, i) => v + moved[side][i]) as Pt;
/** Which spot someone standing here is on, or null. */
export function spotHere(side: number, x: number, y: number): number | null {
  const i = SPOTS.findIndex((_, s) => Math.hypot(spotAt(side, s)[0] - x, spotAt(side, s)[1] - y) < 0.3);
  return i < 0 ? null : i;
}
/** Plays saved before January 2027 have the spots 1.9 ft apart in one row. Anywhere else someone was put stays. */
export function fromOldRow(side: number, [x, y]: Pt): Pt {
  const spot = (y - 60) / 1.9 + 2;
  return x === (side ? 146 : 4) && spot > -0.1 && spot < 4.1 && Math.abs(spot - Math.round(spot)) < 0.05 ? atEnds(side, Math.round(spot)) : [x, y];
}

/** Who goes where: spots in order across the field, to runs in the same order, so nobody has to cross a teammate. */
export function inOrder<T>(players: T[], spots: number[], angle: (p: T) => number): Array<[T, number]> {
  const s = [...spots].sort((a, b) => a - b);
  return players.map((p) => ({ p, a: angle(p) })).sort((a, b) => a.a - b.a).map(({ p }, i) => [p, s[i]]);
}

/** How they stand: hip height, lean, turn of the chest and hips, where the free hand is from the collar, each foot (ahead, out), and how far the back one's toe tips. */
export interface Stance { turn: number; hip: number; lean: number; chest: number; hips: number; free: number[]; back: number[]; front: number[]; toe: number; gun: number[][] }
// The marker's place from their feet, for a left hand and a right one, with the tip on the box: three directions and a spot, by column. A mirrored spot has it all the other way around.
const other = (m: number[]) => m.map((v, i) => ([2, 5, 6, 7, 11].includes(i) ? -v : v));
const MIDGUN = [-0.447, -0.89, -0.087, 0.894, -0.445, -0.044, 0, -0.098, 0.995, -0.254, 2.958, 0.883];
const END: Stance = { turn: -1.491, hip: 2.8, lean: 0.3, chest: 0.45, hips: 0.25, free: [0.85, -1.15, 0.35], back: [-0.65, 0.4], front: [0.85, 0.45], toe: -0.5, gun: [
  [-0.459, -0.885, 0.075, 0.888, -0.46, 0.003, 0.032, 0.068, 0.997, -0.677, 3, -0.723],
  [-0.465, -0.885, -0.001, 0.885, -0.465, -0.037, 0.032, -0.018, 0.999, -0.262, 3.001, 0.791]] };
const WING: Stance = { turn: -0.785, hip: 2.85, lean: 0.24, chest: 0.35, hips: 0.2, free: [0.8, -1.2, 0.3], back: [-0.5, 0.45], front: [0.7, 0.45], toe: -0.4, gun: [
  [-0.424, -0.819, -0.386, 0.855, -0.502, 0.126, -0.297, -0.276, 0.914, -0.061, 2.832, -0.51],
  [-0.444, -0.818, -0.366, 0.845, -0.518, 0.134, -0.299, -0.25, 0.921, -0.67, 2.831, 0.223]] };
const MIDDLE: Stance = { turn: 0, hip: 2.88, lean: 0.2, chest: 0.35, hips: 0.2, free: [0.8, -1.25, 0.3], back: [-0.5, 0.45], front: [0.6, 0.45], toe: -0.35, gun: [other(MIDGUN), MIDGUN] };
const flip = (s: Stance): Stance => ({ ...s, turn: -s.turn, gun: [other(s.gun[1]), other(s.gun[0])] });
/** By spot, as your own team stands. Someone on the far box at spot s stands like 4 - s, turned around. */
export const STANCES = [END, WING, MIDDLE, flip(WING), flip(END)];
