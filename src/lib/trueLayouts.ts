// The true version of each built-in 2026 NXL layout (Goldy, Jan 1): built on Goldy's iPad, sent with Save to Files, and the
// same in Dodgy and Field Day. Pure, so it can be tested; putting one on a device that has the old one is trueLayoutsStep.ts.
//
// To add one: `node scripts/true-layout.mjs <file>.dodgy.json <layout id>`, then list it under FIXED below, raise its `at`
// in src/field/examples.ts, and raise TRUE_LAYOUTS in startupSteps.ts by one.
import type { Mark, PlacedBunker } from './types';
import type { Breakout } from '../track/types';
import lonestar1 from './trueLayouts/nxl-2026-lonestar-1.json' with { type: 'json' };
import midAtlantic1 from './trueLayouts/nxl-2026-mid-atlantic-1.json' with { type: 'json' };
import midwest1 from './trueLayouts/nxl-2026-midwest-1.json' with { type: 'json' };
import tampaBay1 from './trueLayouts/nxl-2026-tampa-bay-1.json' with { type: 'json' };
import worldCup1 from './trueLayouts/worldcup-2026-1.json' with { type: 'json' };
import { bunkerFor, type BunkerSpot } from '../track/bunkerSpots.ts';

/** Every fix to a layout, by Dodgy's layout id, oldest first. The last one is the true layout. */
export const FIXED: Record<string, PlacedBunker[][]> = {
  'worldcup-2026': [worldCup1 as PlacedBunker[]],
  'nxl-2026-lonestar': [lonestar1 as PlacedBunker[]],
  'nxl-2026-midwest': [midwest1 as PlacedBunker[]],
  'nxl-2026-mid-atlantic': [midAtlantic1 as PlacedBunker[]],
  'nxl-2026-tampa-bay': [tampaBay1 as PlacedBunker[]],
};

/** One bunker swapped for another kind stands about where the old one did. */
const SWAP_FT = 4;
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * A fix with the ids and names of the version before it. A bunker that stands where one was taken out takes that one's id,
 * so a note or a logo on it stays on it.
 */
export function settle(before: PlacedBunker[], fixed: PlacedBunker[]): PlacedBunker[] {
  const has = new Set(fixed.map((b) => b.id));
  const was = new Map(before.map((b) => [b.id, b]));
  const out = before.filter((b) => !has.has(b.id));
  const pairs = fixed
    .filter((b) => !was.has(b.id))
    .flatMap((b) => out.map((o) => ({ b, o, d: apart(b, o) })))
    .filter((p) => p.d <= SWAP_FT)
    .sort((p, q) => p.d - q.d);
  const ids = new Map<string, string>();
  const taken = new Set<string>();
  for (const { b, o } of pairs) {
    if (ids.has(b.id) || taken.has(o.id)) continue;
    ids.set(b.id, o.id);
    taken.add(o.id);
  }
  const idOf = (id: string) => ids.get(id) ?? id;
  return fixed.map((b) => {
    const id = idOf(b.id);
    const { name, name2, pub, nameAt } = was.get(id) ?? {};
    return { ...b, id, ...(b.twinId && { twinId: idOf(b.twinId) }), ...(name && { name }), ...(name2 && { name2 }), ...(pub && { pub }), ...(nameAt && { nameAt }) };
  });
}

/** Every version of a layout, from how it was first built in to the true one. */
export const versionsOf = (start: PlacedBunker[], fixes: PlacedBunker[][] = []): PlacedBunker[][] =>
  fixes.reduce((all, f) => [...all, settle(all.at(-1)!, f)], [start]);

/** The true layout, for a device that doesn't have it yet. */
export const trueBunkers = (id: string, start: PlacedBunker[]): PlacedBunker[] => versionsOf(start, FIXED[id]).at(-1)!;

const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
/** Whether nobody moved, turned, added, or took out a bunker. Names, colors, and stakes don't count. */
export function untouched(mine: PlacedBunker[], built: PlacedBunker[]): boolean {
  const by = new Map(built.map((b) => [b.id, b]));
  return (
    mine.length === built.length &&
    mine.every((b) => {
      const o = by.get(b.id);
      return !!o && o.typeId === b.typeId && near(o.x, b.x) && near(o.y, b.y) && o.rot === b.rot && o.orientation === b.orientation && !!o.flip === !!b.flip && !!o.over === !!b.over;
    })
  );
}

/** The true bunkers for a copy on a device, keeping its names and colors. Null = it's true already, or someone changed it, so it's theirs. */
export function toTrue(mine: PlacedBunker[], versions: PlacedBunker[][]): PlacedBunker[] | null {
  if (!versions.slice(0, -1).some((v) => untouched(mine, v))) return null;
  const by = new Map(mine.map((b) => [b.id, b]));
  return versions.at(-1)!.map((b) => {
    const m = by.get(b.id);
    if (!m) return { ...b };
    const { typeId, x, y, rot, orientation, flip, over, twinId } = b;
    return { ...m, typeId, x, y, rot, orientation, flip, over, twinId, set: m.set || b.set };
  });
}

/**
 * Moves a drawn spot along with the bunker it's at. Plans say where on the field, not which bunker, so a spot only moves when
 * staying put would leave it at another bunker, or at none. One whose bunker is gone stays where it was drawn.
 */
export function carrier(before: BunkerSpot[], after: BunkerSpot[]): (x: number, y: number) => [number, number] {
  return (x, y) => {
    const id = bunkerFor(x, y, before);
    const from = before.find((b) => b.id === id);
    const to = after.find((b) => b.id === id);
    if (!from || !to || bunkerFor(x, y, after) === id) return [x, y];
    return [x + to.x - from.x, y + to.y - from.y];
  };
}
type Carry = ReturnType<typeof carrier>;

/** Plan's lanes, bounces, and breakouts. The same object comes back for a line that didn't move. */
export const carryMark = (m: Mark, carry: Carry): Mark => {
  const points = m.points.flatMap((_, i) => (i % 2 ? [] : carry(m.points[i], m.points[i + 1])));
  return points.every((p, i) => p === m.points[i]) ? m : { ...m, points };
};

/** A saved breakout: where each run ends, and what each shot is aimed at. The same object comes back if nothing moved. */
export function carryBreakout(b: Breakout, carry: Carry): Breakout {
  let moved = false;
  const go = (x: number, y: number): [number, number] => {
    const to = carry(x, y);
    if (to[0] !== x || to[1] !== y) moved = true;
    return to;
  };
  const slots = b.slots.map((s) => {
    /** Where the run before ended: the next route starts there. */
    let from: [number, number] | undefined;
    return {
      ...s,
      steps: s.steps.map((t) => {
        const [x, y] = go(t.x, t.y);
        const path = t.path && t.path.length >= 4 ? [...(from ?? t.path.slice(0, 2)), ...t.path.slice(2, -2), x, y] : t.path;
        from = [x, y];
        const aim = t.tx !== undefined && t.ty !== undefined ? go(t.tx, t.ty) : undefined;
        return {
          ...t, x, y,
          ...(path && { path }),
          ...(aim && { tx: aim[0], ty: aim[1] }),
          ...(t.shots && { shots: t.shots.map((q) => { const [tx, ty] = go(q.tx, q.ty); return { ...q, tx, ty }; }) }),
        };
      }),
    };
  });
  return moved ? { ...b, slots } : b;
}
