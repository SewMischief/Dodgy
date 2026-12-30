import type { Layout, Mark, MarkLayer, Settings, Zone } from './types';

export const LAYERS: Array<{ id: MarkLayer; name: string; one: string; color: string; how: string }> = [
  { id: 'bounce', name: 'Bounce shots', one: 'Bounce shot', color: '#2fd3ff', how: 'Drag from the shooter, through the bounce spot, to the target.' },
  { id: 'lane', name: 'Shooting lanes', one: 'Shooting lane', color: '#ffb020', how: 'Drag from the shooter to where the lane goes.' },
  { id: 'breakout', name: 'Breakouts', one: 'Breakout', color: '#ff5fd2', how: 'Drag the path a player runs off the break.' },
];

export const layerInfo = (id: MarkLayer) => LAYERS.find((l) => l.id === id)!;

export const layerShown = (s: Settings, id: MarkLayer) => !!s.layers?.[id];

export const marksOf = (l: Layout) => l.marks ?? [];

/** Dead zones are gone (Goldy, Dec 17): ones drawn before stay as ordinary zones, in the color they had. */
export function plainZones<T extends { zones: Zone[] }>(l: T): T {
  if (!l.zones.some((z) => 'dead' in z)) return l;
  return { ...l, zones: l.zones.map(({ id, name, points, color }) => ({ id, name, points, color })) };
}

/** Drops the old "show dead zones" switch from saved settings. */
export function plainShow(s: Settings): Settings {
  if (!s.show || !('dead' in s.show)) return s;
  const { dead: _gone, ...show } = s.show as Settings['show'] & { dead?: boolean };
  return { ...s, show };
}

/** What the field walks show until someone flips the switch: names yes, zones no (Goldy, Dec 25). */
export const SHOW_DEFAULTS = { zones: false, names: true };
export const shows = (s: Settings, what: 'zones' | 'names') => s.show?.[what] ?? SHOW_DEFAULTS[what];

/** For a layout someone sent: the switches that show everything drawn on it, whatever was hidden before. */
export function showDrawn(l: Pick<Layout, 'marks' | 'zones'>, s: Settings): Partial<Settings> {
  return {
    ...(l.marks?.length && { layers: { ...s.layers, ...Object.fromEntries(l.marks.map((m) => [m.layer, true])) } }),
    ...(l.zones.length && { show: { ...s.show, zones: true } }),
  };
}

export const GUN_HEIGHT = 4;

/**
 * Heights of a mark's points, ft: saved ones, or defaults by layer. `gun`: where a lane's paint leaves from, the Shot
 * card's shooter (a lane starts there unless its own barrel height was set with the slider).
 */
export function markHeights(m: Mark, gun = GUN_HEIGHT): number[] {
  const n = m.points.length / 2;
  if (m.layer === 'lane') return Array.from({ length: n }, (_, i) => (i === 0 && !m.hand?.includes(0) ? gun : m.heights?.length === n ? m.heights[i] : i === 0 ? gun : 3));
  if (m.heights && m.heights.length === n) return m.heights;
  if (m.layer === 'breakout') return Array(n).fill(0.35);
  return Array(n).fill(GUN_HEIGHT);
}

/** One point's height set with a slider. It stays there when the line is moved, in 2D or 3D. */
export function setMarkHeight(m: Mark, i: number, ft: number, gun = GUN_HEIGHT): Mark {
  const heights = markHeights(m, gun).slice();
  heights[i] = ft;
  return { ...m, heights, hand: [...new Set([...(m.hand ?? []), i])].sort((a, b) => a - b) };
}

/** Hand-set point indexes from a file: only ones the mark has, or undefined with none. */
export function cleanHand(v: number[] | null | undefined, n: number): number[] | undefined {
  const good = v?.filter((i) => Number.isInteger(i) && i >= 0 && i < n);
  return good?.length ? good : undefined;
}

/** What each point of a shot is called on its height sliders. Breakouts run along the ground, so they have none. */
export function heightNames(m: Mark): string[] {
  const n = m.points.length / 2;
  if (m.layer === 'breakout') return [];
  return Array.from({ length: n }, (_, i) => (i === 0 ? 'Barrel' : i === n - 1 ? 'Target' : n > 3 ? 'Bounce ' + i : 'Bounce'));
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

/** Lines without how and when they came in (Mark.got): to compare, or for a team plan. */
export const plainMarks = (marks: Mark[] = []): Mark[] => marks.map(({ got: _got, at: _at, ...m }) => m);
