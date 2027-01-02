// The layouts that come with Play. Pure, so it can be tested without the game.
import { exampleLayouts } from '../field/examples.ts';
import { worldCupLayout } from '../lib/seed.ts';
import { untouched } from '../lib/trueLayouts.ts';
import type { PlacedBunker } from '../lib/types';
import type { PlayField } from './setup';

/**
 * Field Day's 2026 NXL layouts, so Goldy's true ones (src/lib/trueLayouts.ts) are here too, and World Cup 2021. Their names
 * are their ids, which is what plays saved before the move use, so "Open" stays out of them. A 1v1 one came later, so it keeps
 * the id it has as a field, and isn't listed a second time beside your own.
 */
export function builtIn(): PlayField[] {
  const f = (name: string, bunkers: PlacedBunker[]) => ({ id: name, name, bunkers });
  return [...exampleLayouts().map((l) => l.startBoxes ? { id: l.id, name: l.name, bunkers: l.bunkers, startBoxes: l.startBoxes } : f(l.name.replace(' Open', ''), l.bunkers)), f('World Cup 2021', worldCupLayout().bunkers)];
}

/**
 * Everything to play on: the saved fields, then the ones that come with Play. Field Day keeps the 2026 NXL layouts as fields
 * too, so one nobody changed is the one that comes with Play, and is listed once, with the same plays and times. Once it's
 * changed it's a field of its own, and the original is back beside it. World Cup 2026 was a field there before the others, with
 * plays and times of its own, so it stays one.
 */
export function playFields(saved: PlayField[]): PlayField[] {
  const built = builtIn();
  const examples = new Map(exampleLayouts().slice(1).map((l) => [l.id, l.name.replace(' Open', '')]));
  const fields = saved.map((f) => {
    const same = built.find((b) => b.id === examples.get(f.id));
    return same && untouched(f.bunkers, same.bunkers) ? { ...f, id: same.id } : f;
  });
  return [...fields, ...built.filter((b) => !fields.some((f) => f.id === b.id))];
}
