// Where you keep Play's buttons, and which ones you removed (Goldy, Dec 29): the saved places, and finding room for a button.
// game.js puts them on the screen. Upright and sideways each keep their own places; a removed button is gone from both.

/** Middle of something on the screen, and its size, in pixels. */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
  round: boolean;
}
/** The room a button's middle can be in: left, top, right, bottom. */
export type Room = [number, number, number, number];
/** A place is a share of that room, so it's still on the screen after the screen changes size. */
export type Places = Record<string, [number, number]>;
export interface Kept {
  /** Only the ones you removed (true) or put back (false). The rest follow what this device starts with, and your settings. */
  gone: Record<string, boolean>;
  up: Places;
  side: Places;
  /** Whether Swap thumbs was on when these were saved. */
  swap: boolean;
}

const KEY = 'dodgy:fps:buttons';
const share = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;
const places = (v: unknown): Places =>
  Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter((e): e is [string, [number, number]] => Array.isArray(e[1]) && e[1].length === 2 && e[1].every(share)));

export const noChanges = (swap: boolean): Kept => ({ gone: {}, up: {}, side: {}, swap });

export function loadButtons(swap: boolean, store: Pick<Storage, 'getItem'> = localStorage): Kept {
  try {
    const k = JSON.parse(store.getItem(KEY) ?? 'null');
    if (!k || typeof k !== 'object') return noChanges(swap);
    return { gone: Object.fromEntries(Object.entries(k.gone ?? {}).filter((e): e is [string, boolean] => typeof e[1] === 'boolean')), up: places(k.up), side: places(k.side), swap: !!k.swap };
  } catch {
    return noChanges(swap);
  }
}

export function saveButtons(k: Kept, store: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    store.setItem(KEY, JSON.stringify(k));
  } catch {
    // Full or blocked: the buttons stay where you put them until Play closes.
  }
}

/** The same places for the other hand. Only what your thumbs use moves over, as with Swap thumbs. */
export const mirrored = (p: Places, thumbs: readonly string[]): Places => Object.fromEntries(Object.entries(p).map(([id, [x, y]]) => [id, [thumbs.includes(id) ? 1 - x : x, y]]));

const clamp = (v: number, a: number, b: number) => (b < a ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
export const roomFor = (s: { w: number; h: number }, W: number, H: number, edge = 4): Room => [s.w / 2 + edge, s.h / 2 + edge, W - s.w / 2 - edge, H - s.h / 2 - edge];
export const inRoom = (x: number, y: number, r: Room): [number, number] => [clamp(x, r[0], r[2]), clamp(y, r[1], r[3])];
export const toPlace = (x: number, y: number, r: Room): [number, number] => [r[2] > r[0] ? clamp((x - r[0]) / (r[2] - r[0]), 0, 1) : 0.5, r[3] > r[1] ? clamp((y - r[1]) / (r[3] - r[1]), 0, 1) : 0.5];
export const fromPlace = (p: [number, number], r: Room): [number, number] => [r[0] + p[0] * (r[2] - r[0]), r[1] + p[1] * (r[3] - r[1])];

/** How far apart two things are. Below 0, they overlap. */
export function gap(a: Spot, b: Spot): number {
  if (a.round && b.round) return Math.hypot(a.x - b.x, a.y - b.y) - (a.w + b.w) / 2;
  const dx = Math.abs(a.x - b.x) - (a.round ? 0 : a.w / 2) - (b.round ? 0 : b.w / 2);
  const dy = Math.abs(a.y - b.y) - (a.round ? 0 : a.h / 2) - (b.round ? 0 : b.h / 2);
  if (a.round || b.round) return Math.hypot(Math.max(0, dx), Math.max(0, dy)) - (a.round ? a.w : b.w) / 2;
  return Math.max(dx, dy);
}

/** The closest spot to where `s` is that's in its room and touches nothing in `taken`. Where it is, if nothing is free. */
export function findRoom(s: Spot, taken: Spot[], room: Room): [number, number] {
  const free = (x: number, y: number, apart: number) => taken.every((t) => gap({ ...s, x, y }, t) > apart);
  const [x, y] = inRoom(s.x, s.y, room);
  if (free(x, y, -1)) return [x, y];
  const far = Math.hypot(room[2] - room[0], room[3] - room[1]);
  for (let d = 4; d < far; d += 4)
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const X = x + Math.cos(a) * d;
      const Y = y + Math.sin(a) * d;
      if (X >= room[0] && X <= room[2] && Y >= room[1] && Y <= room[3] && free(X, Y, 4)) return [X, Y];
    }
  return [x, y];
}
