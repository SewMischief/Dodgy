import { layersOf } from './blockShape';
import { canFlipOver, typeById } from './library';
import { bunkerGeometry } from './scene3d';
import type { SightBlocker } from './sight';
import type { BunkerType, PlacedBunker } from './types';

// Needs the 3D shapes, so 2D screens load this file only when they use it (useBlockers.ts).

const made = new Map<string, SightBlocker[]>();
/** A bunker type's layers in one pose, worked out once from the same 3D shape you see. */
function layers(t: BunkerType, o: PlacedBunker['orientation'], over: boolean): SightBlocker[] {
  const key = JSON.stringify([t.model, t.shape, t.length, t.width, t.height, t.topSize, o, over]);
  let l = made.get(key);
  if (!l) {
    const g = bunkerGeometry(t, o, over);
    made.set(key, (l = layersOf(g.getAttribute('position').array, g.index?.array ?? null)));
    g.dispose();
  }
  return l;
}

/** Bunkers as sight lines and paint meet them: each one's real shape, in layers, where it stands on the field. */
export const blockersOf = (bunkers: PlacedBunker[], library: BunkerType[]): SightBlocker[] =>
  bunkers.flatMap((b) => {
    const t = typeById(library, b.typeId);
    if (!t) return [];
    const a = (b.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), f = b.flip ? -1 : 1;
    const placed = new Map<SightBlocker, SightBlocker>();
    for (const l of layers(t, b.orientation, canFlipOver(t, b.orientation) && !!b.over)) {
      const outline: number[] = [];
      for (let i = 0; i < l.outline.length; i += 2) {
        const x = l.outline[i], y = l.outline[i + 1] * f;
        outline.push(b.x + x * c - y * s, b.y + x * s + y * c);
      }
      placed.set(l, { outline, height: l.height, on: l.on && placed.get(l.on) });
    }
    return [...placed.values()];
  });
