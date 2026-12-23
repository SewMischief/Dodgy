import type { BunkerType, Layout, Mark } from './types';
import { footprintRadius, placedHeight, typeById } from './library';
import { GUN_HEIGHT } from './marks';

/** How tall the bunker at this spot is (within 1.5 ft of it), or null with none there. */
export function bunkerTopAt(layout: Layout, library: BunkerType[], x: number, y: number): number | null {
  let best: { d: number; h: number } | null = null;
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t) continue;
    const d = Math.hypot(b.x - x, b.y - y) - footprintRadius(t, b.orientation);
    if (d > 1.5) continue;
    if (!best || d < best.d) best = { d, h: placedHeight(t, b.orientation) };
  }
  return best && best.h;
}

/**
 * Height of a bounce spot marked in 2D: about 4 ft, or lower on a short bunker so the ball
 * still hits the side of it (Goldy).
 */
export function bounceHeightAt(layout: Layout, library: BunkerType[], x: number, y: number): number {
  const top = bunkerTopAt(layout, library, x, y);
  return top === null ? GUN_HEIGHT : Math.min(GUN_HEIGHT, Math.max(0.8, top * 0.7));
}

/**
 * Heights for a mark drawn or moved in 2D. `was`: the mark before the move; points that stayed put, and ones set with
 * a height slider, keep the height they had.
 */
export function heights2D(m: Mark, layout: Layout, library: BunkerType[], was?: Mark): number[] | undefined {
  const n = m.points.length / 2;
  if (m.layer === 'breakout') return undefined;
  const old = was?.heights?.length === n && was.points.length === m.points.length ? was : undefined;
  return Array.from({ length: n }, (_, i) => {
    const x = m.points[i * 2], y = m.points[i * 2 + 1];
    if (old && (old.hand?.includes(i) || (old.points[i * 2] === x && old.points[i * 2 + 1] === y))) return old.heights![i];
    if (i === 0) return GUN_HEIGHT;
    if (m.layer === 'lane') return 3;
    return i === n - 1 ? GUN_HEIGHT : bounceHeightAt(layout, library, x, y);
  });
}
