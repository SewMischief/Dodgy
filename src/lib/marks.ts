import type { Layout, Mark, MarkLayer, Settings, Zone } from './types';

export const LAYERS: Array<{ id: MarkLayer; name: string; one: string; color: string; how: string }> = [
  { id: 'bounce', name: 'Bounce shots', one: 'Bounce shot', color: '#2fd3ff', how: 'Drag from the shooter, through the bounce spot, to the target.' },
  { id: 'lane', name: 'Shooting lanes', one: 'Shooting lane', color: '#ffb020', how: 'Drag from the shooter to where the lane goes.' },
  { id: 'breakout', name: 'Breakouts', one: 'Breakout', color: '#ff5fd2', how: 'Drag the path a player runs off the break.' },
];

export const layerInfo = (id: MarkLayer) => LAYERS.find((l) => l.id === id)!;

export const layerShown = (s: Settings, id: MarkLayer) => !!s.layers?.[id];

export const marksOf = (l: Layout) => l.marks ?? [];

/** Shown unless turned off: zones, dead zones and bunker names in the field walks. */
export const shows = (s: Settings, what: 'zones' | 'dead' | 'names') => s.show?.[what] !== false;

/** Lob arcs top out this high above the ground, then drop back down (Goldy: 8 ft). */
export const LOB_PEAK = 8;
/** How far along the lane the top of the lob is: past the middle, so the drop at the end is steeper than the rise. */
export const LOB_TOP_AT = 0.62;

/** Height of a lob at t (0 at the shooter, 1 at the landing spot): rises smoothly to the peak, then falls off faster. */
export function lobHeight(t: number, start: number, end: number, peak: number): number {
  if (t <= LOB_TOP_AT) {
    const u = 1 - t / LOB_TOP_AT;
    return peak - (peak - start) * u * u;
  }
  const u = (t - LOB_TOP_AT) / (1 - LOB_TOP_AT);
  return peak - (peak - end) * u * u;
}
export const GUN_HEIGHT = 4;

/** Heights of a mark's points: saved ones, or defaults by layer. */
export function markHeights(m: Mark): number[] {
  const n = m.points.length / 2;
  if (m.heights && m.heights.length === n) return m.heights;
  if (m.layer === 'breakout') return Array(n).fill(0.35);
  if (m.layer === 'lane') return Array.from({ length: n }, (_, i) => (i === 0 ? GUN_HEIGHT : 3));
  return Array(n).fill(GUN_HEIGHT);
}

/** Turns a finger path into a mark: lanes become straight, the others keep a few corner points. */
export function pathToMark(layer: MarkLayer, pts: number[], id: string): Mark | null {
  if (pts.length < 4) return null;
  const x0 = pts[0];
  const y0 = pts[1];
  const x1 = pts[pts.length - 2];
  const y1 = pts[pts.length - 1];
  if (Math.hypot(x1 - x0, y1 - y0) < 2 && layer !== 'breakout') return null;
  if (layer === 'lane') return { id, layer, points: [x0, y0, x1, y1] };
  if (layer === 'bounce') return { id, layer, points: bouncePoints(pts) };
  return { id, layer, points: rdp(pts, 1.2) };
}

/** A bounce shot is start, bounce spot (the point farthest off the straight line) and end. */
function bouncePoints(pts: number[]): number[] {
  const x0 = pts[0];
  const y0 = pts[1];
  const x1 = pts[pts.length - 2];
  const y1 = pts[pts.length - 1];
  let best = -1;
  let bi = 0;
  for (let i = 2; i < pts.length - 2; i += 2) {
    const d = distToSeg(pts[i], pts[i + 1], x0, y0, x1, y1);
    if (d > best) {
      best = d;
      bi = i;
    }
  }
  if (best < 1.5) return [x0, y0, x1, y1];
  return [x0, y0, pts[bi], pts[bi + 1], x1, y1];
}

function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Keeps the shape of a path with fewer points (Ramer–Douglas–Peucker). */
export function rdp(pts: number[], eps: number): number[] {
  const n = pts.length / 2;
  if (n <= 2) return pts.slice();
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: Array<[number, number]> = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let best = -1;
    let bi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distToSeg(pts[i * 2], pts[i * 2 + 1], pts[a * 2], pts[a * 2 + 1], pts[b * 2], pts[b * 2 + 1]);
      if (d > best) {
        best = d;
        bi = i;
      }
    }
    if (best > eps && bi > 0) {
      keep[bi] = 1;
      stack.push([a, bi], [bi, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1]);
  return out;
}

/** Distance from a point to a mark's path, for tapping on marks. */
/** A readable date range like "Mar 3–6, 2027". */
export function formatDates(start?: string, end?: string): string {
  const f = (s: string, opts: Intl.DateTimeFormatOptions) => new Date(s + 'T12:00:00').toLocaleDateString(undefined, opts);
  if (!start) return '';
  if (!end || end === start) return f(start, { month: 'short', day: 'numeric', year: 'numeric' });
  return `${f(start, { month: 'short', day: 'numeric' })} – ${f(end, { month: 'short', day: 'numeric', year: 'numeric' })}`;
}
