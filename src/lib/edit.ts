import type { BunkerType, Layout, Orientation, PlacedBunker, Settings } from './types';
import { footprint } from './library';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { newId } from './store';

export const CENTER_X = FIELD_LENGTH / 2;

export function normRot(r: number): number {
  let v = r % 360;
  if (v < 0) v += 360;
  return Math.round(v * 10) / 10;
}

export function snapValue(v: number, step: number): number {
  return Math.round(v / step) * step;
}

/** How close (in feet) an edge, corner or middle must be to a line before the magnet pulls it in. */
export const MAGNET_FT = 0.9;

/** The points of a bunker that like to line up with the grid: its middle, corners and outer edges. */
function alignPoints(t: BunkerType, o: Orientation, rot: number, flip?: boolean): Array<[number, number]> {
  const f = footprint(t, o);
  const local: Array<[number, number]> = [];
  if (f.kind === 'circle') local.push([f.r, 0], [-f.r, 0], [0, f.r], [0, -f.r]);
  else for (let i = 0; i < f.pts.length; i += 2) local.push([f.pts[i], f.pts[i + 1]]);
  const a = (rot * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const out: Array<[number, number]> = [[0, 0]];
  for (const [lx, ly0] of local) {
    const ly = flip ? -ly0 : ly0;
    out.push([lx * c - ly * s, lx * s + ly * c]);
  }
  return out;
}

/**
 * A gentle magnet: the bunker moves freely, but when its middle, an edge or a corner comes within
 * about a foot of a grid line, it is pulled onto that line. Each direction is handled on its own.
 */
export function magnetSnap(x: number, y: number, t: BunkerType | undefined, o: Orientation, rot: number, flip: boolean | undefined, step: number): [number, number] {
  const pts = t ? alignPoints(t, o, rot, flip) : [[0, 0] as [number, number]];
  const pull = (v: number, offs: number[]) => {
    let best = 0;
    let bestD = MAGNET_FT;
    for (const off of offs) {
      const p = v + off;
      const d = snapValue(p, step) - p;
      if (Math.abs(d) < Math.abs(bestD)) {
        best = d;
        bestD = d;
      }
    }
    return Math.abs(bestD) < MAGNET_FT ? v + best : v;
  };
  // Extremes first: the outer edges matter most, then the middle.
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [pull(x, [Math.min(...xs), Math.max(...xs), ...xs]), pull(y, [Math.min(...ys), Math.max(...ys), ...ys])];
}

/** Rotation magnet: within a few degrees of a 15 degree step, it settles on the step. */
export function clampToField(x: number, y: number): [number, number] {
  return [Math.min(FIELD_LENGTH, Math.max(0, x)), Math.min(FIELD_WIDTH, Math.max(0, y))];
}

/**
 * NXL layouts are the same from both ends: the snake side stays on the same sideline, so the
 * layout mirrors across the center (50) line. The twin sits at the same distance from the
 * other back line, reflected (rotated and flipped), so a wedge tilted toward the snake on one
 * half also tilts toward the snake on the other half.
 */
export function mirrorOf(b: Pick<PlacedBunker, 'x' | 'y' | 'rot'> & { flip?: boolean }) {
  return { x: FIELD_LENGTH - b.x, y: b.y, rot: normRot(180 - b.rot), flip: !b.flip };
}

export function isOnCenterLine(x: number): boolean {
  return Math.abs(x - CENTER_X) < 1.5;
}

/** Returns new bunkers to add (one, or two when mirroring). */
export function makeBunker(type: BunkerType, x: number, y: number, settings: Settings): PlacedBunker[] {
  let px = x;
  let py = y;
  if (settings.snap) [px, py] = magnetSnap(px, py, type, type.orientations[0], 0, false, settings.snapStep);
  [px, py] = clampToField(px, py);
  const a: PlacedBunker = { id: newId(), typeId: type.id, x: px, y: py, rot: 0, orientation: type.orientations[0] };
  if (!settings.mirror || isOnCenterLine(px)) return [a];
  const m = mirrorOf(a);
  const b: PlacedBunker = { ...a, id: newId(), x: m.x, y: m.y, rot: m.rot, flip: m.flip, twinId: a.id };
  a.twinId = b.id;
  return [a, b];
}

/** Applies a change to one bunker and, when mirroring, to its twin. */
export function updateBunker(layout: Layout, id: string, patch: Partial<PlacedBunker>, mirror: boolean): Layout {
  const target = layout.bunkers.find((b) => b.id === id);
  if (!target) return layout;
  const next = { ...target, ...patch };
  const twinId = mirror ? target.twinId : undefined;
  return {
    ...layout,
    bunkers: layout.bunkers.map((b) => {
      if (b.id === id) return next;
      if (twinId && b.id === twinId) {
        const m = mirrorOf(next);
        const tp: Partial<PlacedBunker> = {};
        if ('x' in patch || 'y' in patch) Object.assign(tp, { x: m.x, y: m.y });
        if ('rot' in patch) tp.rot = m.rot;
        if ('orientation' in patch) tp.orientation = patch.orientation;
        if ('typeId' in patch) tp.typeId = patch.typeId;
        if ('air' in patch) tp.air = patch.air;
        if ('set' in patch) tp.set = patch.set;
        return { ...b, ...tp };
      }
      return b;
    }),
  };
}

export function removeBunker(layout: Layout, id: string, mirror: boolean): Layout {
  const target = layout.bunkers.find((b) => b.id === id);
  if (!target) return layout;
  const kill = new Set([id]);
  if (mirror && target.twinId) kill.add(target.twinId);
  return {
    ...layout,
    bunkers: layout.bunkers
      .filter((b) => !kill.has(b.id))
      // A twin left behind (mirror off) becomes a normal single bunker.
      .map((b) => (b.twinId && kill.has(b.twinId) ? { ...b, twinId: undefined } : b)),
  };
}

export function duplicateBunker(layout: Layout, id: string, settings: Settings, type: BunkerType): { layout: Layout; newId?: string } {
  const src = layout.bunkers.find((b) => b.id === id);
  if (!src) return { layout };
  const off = settings.snap ? settings.snapStep : 3;
  const made = makeBunker(type, src.x + (src.x < CENTER_X ? off : -off), src.y + off, settings);
  made[0] = { ...made[0], rot: src.rot, orientation: src.orientation, flip: src.flip };
  if (made[1]) {
    const m = mirrorOf(made[0]);
    made[1] = { ...made[1], rot: m.rot, flip: m.flip, orientation: src.orientation };
  }
  return { layout: { ...layout, bunkers: [...layout.bunkers, ...made] }, newId: made[0].id };
}

/**
 * A free spot near (x, y) for a tapped-in bunker, so new bunkers do not pile on top of each
 * other. Stays off the center line so mirroring makes a twin.
 */
export function freeSpot(layout: Layout, lib: BunkerType[], type: BunkerType, x: number, y: number, step: number): [number, number] {
  const r = footprintRadiusOf(type);
  let sx = x;
  if (Math.abs(sx - CENTER_X) < r + 2) sx = CENTER_X - 20;
  const s = Math.max(step, 5);
  const fits = (px: number, py: number) =>
    px > r && px < FIELD_LENGTH - r && py > r && py < FIELD_WIDTH - r && Math.abs(px - CENTER_X) > r + 1 &&
    layout.bunkers.every((b) => {
      const t = lib.find((tt) => tt.id === b.typeId);
      return !t || Math.hypot(b.x - px, b.y - py) > r + footprintRadiusOf(t) + 1;
    });
  for (let ring = 0; ring < 14; ring++) {
    for (let i = -ring; i <= ring; i++) {
      for (const [dx, dy] of [[i, -ring], [i, ring], [-ring, i], [ring, i]]) {
        const px = snapValue(sx, s) + dx * s;
        const py = snapValue(y, s) + dy * s;
        if (fits(px, py)) return [px, py];
      }
    }
  }
  return [sx, y];
}

function footprintRadiusOf(t: BunkerType): number {
  return Math.max(t.length, t.width) / 2;
}

/** Bunkers that can be turned free-hand between stops (Goldy: snake beams need fine angles). */
export const FREE_TURN = new Set(['snake']);
/** How close (in degrees) a free-hand turn must come to a stop before it settles on it. */
export const STOP_PULL = 4;

/** Extra turning stops for a bunker: the angles of "set" bunkers of the same kind (both ends). */
export function setAngleStops(bunkers: PlacedBunker[], typeId: string, skipId?: string): number[] {
  if (!FREE_TURN.has(typeId)) return [];
  const out: number[] = [];
  for (const b of bunkers) {
    if (b.typeId !== typeId || !b.set || b.id === skipId) continue;
    const r = normRot(b.rot);
    if (r % 15 === 0) continue;
    out.push(r, normRot(r + 180));
  }
  return out;
}

function angleGap(a: number, b: number): number {
  const d = Math.abs(normRot(a) - normRot(b));
  return Math.min(d, 360 - d);
}

/**
 * Where a turn lands. Most bunkers move in hard 15 degree steps. Free-turn bunkers (snake beams)
 * go anywhere, but settle on a set beam's angle or a 15 degree line when close to one.
 */
export function turnTo(raw: number, free: boolean, stops: number[]): number {
  if (!free) return normRot(Math.round(raw / 15) * 15);
  let best = raw;
  let gap = STOP_PULL;
  for (const s of stops) {
    const g = angleGap(raw, s);
    if (g <= gap) { best = s; gap = g; }
  }
  if (best !== raw) return normRot(best);
  const fifteen = Math.round(raw / 15) * 15;
  if (angleGap(raw, fifteen) <= STOP_PULL) return normRot(fifteen);
  return normRot(Math.round(raw * 2) / 2);
}

/** The next stop clockwise (dir 1) or counter-clockwise (dir -1): 15 degree lines plus set angles. */
export function nextStop(rot: number, dir: 1 | -1, stops: number[]): number {
  const r = normRot(rot);
  const all = [...stops];
  for (let a = 0; a < 360; a += 15) all.push(a);
  let best = Infinity;
  let pick = r;
  for (const s of all) {
    const d = dir === 1 ? normRot(s - r) : normRot(r - s);
    if (d > 0.05 && d < best) { best = d; pick = s; }
  }
  return normRot(pick);
}
