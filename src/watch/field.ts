// The field in a watcher link: where the bunkers are, and the public names picked for them. Our codes stay here: only
// `pub` names are read, and one with a code in it is left out (src/lib/publicNames.ts).
import type { Layout, Orientation, PlacedBunker } from '../lib/types';
import { PUB_MAX, codesOn, pickedName } from '../lib/publicNames.ts';

/** Bunker types by number. Only ever add to the end: links already shared count on the order. */
export const TYPES = ['giantbrick', 'brick', 'giantwedge', 'wedge', 'dorito', 'babydorito', 'snake', 'maya', 'temple', 'cake', 'tallcake', 'can', 'pin', 'miniwall', 'clover'];
const WAYS: Orientation[] = ['upright', 'lying', 'onEnd'];
/** Spots are kept to a fifth of a foot. */
const STEP = 5;

export interface WatchField {
  /** Bunkers: [type, x, y, turn, way up, flipped, has a mirrored twin]. */
  b: number[][];
  /** Public names: [bunker's place in `b`, name]. */
  n: Array<[number, string]>;
}

export type WatchBunker = Pick<PlacedBunker, 'id' | 'typeId' | 'x' | 'y' | 'rot' | 'orientation' | 'flip' | 'twinId'> & { pub?: string };

const turn = (r: number) => ((Math.round(r) % 360) + 360) % 360;
const row = (b: PlacedBunker, twin: 0 | 1) => [TYPES.indexOf(b.typeId), Math.round(b.x * STEP), Math.round(b.y * STEP), turn(b.rot), Math.max(0, WAYS.indexOf(b.orientation)), b.flip ? 1 : 0, twin];

export function packField(l: Pick<Layout, 'bunkers' | 'zones'>): WatchField | undefined {
  const codes = codesOn(l);
  const out: WatchField = { b: [], n: [] };
  const done = new Set<string>();
  for (const b of l.bunkers) {
    if (!TYPES.includes(b.typeId) || done.has(b.id)) continue;
    const name = pickedName(b, codes);
    // One row does for both ends when the twin really is its mirror image.
    const t = l.bunkers.find((x) => x.id === b.twinId);
    const same = t && !done.has(t.id) && t.typeId === b.typeId && t.orientation === b.orientation && !!t.flip === !b.flip && Math.abs(150 - b.x - t.x) < 0.2 && Math.abs(b.y - t.y) < 0.2 && turn(180 - b.rot - t.rot) === 0 && pickedName(t, codes) === name;
    if (same) done.add(t.id);
    if (name) out.n.push([out.b.length, name]);
    out.b.push(row(b, same ? 1 : 0));
  }
  return out.b.length && out.b.length <= 120 ? out : undefined;
}

/** The bunkers in a link. Their ids come from where they stand, so a watcher's own names stay put in a newer link. */
export function unpackField(f: WatchField): WatchBunker[] {
  const names = new Map(f.n);
  return f.b.flatMap(([t, x5, y5, rot, way, flip, twin], i) => {
    const id = `${t}.${x5}.${y5}`;
    const one: WatchBunker = { id, typeId: TYPES[t], x: x5 / STEP, y: y5 / STEP, rot, orientation: WAYS[way], flip: !!flip, pub: names.get(i) };
    return twin ? [{ ...one, twinId: id + 'm' }, { ...one, id: id + 'm', twinId: id, x: 150 - one.x, rot: turn(180 - rot), flip: !flip }] : [one];
  });
}

const whole = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
export function checkField(f: unknown): f is WatchField {
  const w = f as WatchField;
  return (
    Array.isArray(w?.b) && w.b.length <= 120 && w.b.every((r) => Array.isArray(r) && r.length === 7 && [TYPES.length - 1, 150 * STEP, 120 * STEP, 359, WAYS.length - 1, 1, 1].every((max, i) => whole(r[i], max))) &&
    Array.isArray(w.n) && w.n.length <= 120 && w.n.every((n) => Array.isArray(n) && n.length === 2 && whole(n[0], w.b.length - 1) && typeof n[1] === 'string' && n[1].length <= PUB_MAX)
  );
}
