import type { BunkerType, Layout, Mark } from './types';
import { footprintRadius, placedHeight, typeById } from './library';
import { GUN_HEIGHT } from './marks';

/**
 * Height of a bounce spot marked in 2D: about 4 ft, or lower on a short bunker so the ball
 * still hits the side of it (Goldy).
 */
export function bounceHeightAt(layout: Layout, library: BunkerType[], x: number, y: number): number {
  let best: { d: number; h: number } | null = null;
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t) continue;
    const d = Math.hypot(b.x - x, b.y - y) - footprintRadius(t, b.orientation);
    if (d > 1.5) continue;
    if (!best || d < best.d) best = { d, h: placedHeight(t, b.orientation) };
  }
  return best ? Math.min(GUN_HEIGHT, Math.max(0.8, best.h * 0.7)) : GUN_HEIGHT;
}

/** Heights for a mark drawn or moved in 2D. */
export function heights2D(m: Mark, layout: Layout, library: BunkerType[]): number[] | undefined {
  const n = m.points.length / 2;
  if (m.layer === 'breakout') return undefined;
  if (m.layer === 'lane') return Array.from({ length: n }, (_, i) => (i === 0 ? GUN_HEIGHT : 3));
  return Array.from({ length: n }, (_, i) => (i === 0 || i === n - 1 ? GUN_HEIGHT : bounceHeightAt(layout, library, m.points[i * 2], m.points[i * 2 + 1])));
}
