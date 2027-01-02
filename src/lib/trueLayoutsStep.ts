// Puts Goldy's true layouts (trueLayouts.ts) on a device that still has an older built-in one. A copy whose bunkers someone
// changed is theirs, and stays as it is, Goldy's own included. Scouted games never change.
import { footprintRadius, typeById } from './library';
import { loadLayout, saveLayout } from './store';
import { loadBreakouts, saveBreakouts } from '../track/store';
import { WC26_LAYOUT_ID, wc26Start } from '../track/seedWorldCup2026';
import type { BunkerSpot } from '../track/bunkerSpots';
import { mirrorHalf } from './mirror';
import { NXL_2026_LAYOUTS } from './nxlLayouts';
import { carrier, carryBreakout, carryMark, FIXED, toTrue, versionsOf } from './trueLayouts';
import type { BunkerType, PlacedBunker } from './types';

const START: Record<string, () => PlacedBunker[]> = {
  [WC26_LAYOUT_ID]: wc26Start,
  ...Object.fromEntries(NXL_2026_LAYOUTS.map((n) => [n.id, () => mirrorHalf(n.half, n.id + '-')])),
};

export async function trueLayouts(library: BunkerType[], fixed = FIXED): Promise<void> {
  const spots = (bunkers: PlacedBunker[]): BunkerSpot[] =>
    bunkers.flatMap((b) => {
      const t = typeById(library, b.typeId);
      return t ? [{ id: b.id, x: b.x, y: b.y, r: footprintRadius(t, b.orientation) }] : [];
    });
  for (const [id, fixes] of Object.entries(fixed)) {
    const l = await loadLayout(id);
    const bunkers = l && toTrue(l.bunkers, versionsOf(START[id](), fixes));
    if (!bunkers) continue;
    const carry = carrier(spots(l.bunkers), spots(bunkers));
    const now = Date.now();
    const old = await loadBreakouts(id);
    const breakouts = old.map((b) => {
      const to = carryBreakout(b, carry);
      return to === b ? b : { ...to, updatedAt: now };
    });
    await saveLayout({ ...l, bunkers, ...(l.marks && { marks: l.marks.map((m) => carryMark(m, carry)) }), updatedAt: now });
    if (breakouts.some((b, i) => b !== old[i])) await saveBreakouts(id, breakouts);
  }
}
