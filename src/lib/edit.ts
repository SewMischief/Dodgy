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

/** How close (in feet) an edge or corner must be to a line or crossing before Snap pulls it in (Goldy: about 2 ft). */
export const MAGNET_FT = 2;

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

/** Shapes whose 3D-file outline is a rounded box: their corners are the corners of that box. */
const BOXY = new Set(['box', 'wall', 'giantwedge', 'wing', 'pyramid', 'startbase']);

/** A bunker's real corners on the field (none for round shapes and snake beams). */
function cornerPoints(t: BunkerType, o: Orientation, rot: number, flip?: boolean): Array<[number, number]> {
  const f = footprint(t, o);
  if (f.kind !== 'poly') return [];
  let local: Array<[number, number]> = [];
  if (f.pts.length <= 16) for (let i = 0; i < f.pts.length; i += 2) local.push([f.pts[i], f.pts[i + 1]]);
  else if (BOXY.has(t.shape)) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < f.pts.length; i += 2) {
      x0 = Math.min(x0, f.pts[i]); x1 = Math.max(x1, f.pts[i]);
      y0 = Math.min(y0, f.pts[i + 1]); y1 = Math.max(y1, f.pts[i + 1]);
    }
    local = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  }
  const a = (rot * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return local.map(([lx, ly0]) => {
    const ly = flip ? -ly0 : ly0;
    return [lx * c - ly * s, lx * s + ly * c] as [number, number];
  });
}

/**
 * Snap (Goldy, Dec 12): a corner near a grid crossing goes onto the crossing; otherwise an outer
 * edge near a grid line goes onto the line (each direction on its own), then the middle. "Near" is
 * about 2 real feet, less on a fine grid. The 3D field paints the same lines, so edges touch there too.
 */
export function magnetSnap(x: number, y: number, t: BunkerType | undefined, o: Orientation, rot: number, flip: boolean | undefined, step: number): [number, number] {
  const tol = Math.min(MAGNET_FT, step * 0.4);
  const pts = t ? alignPoints(t, o, rot, flip) : [[0, 0] as [number, number]];
  const corners = t ? cornerPoints(t, o, rot, flip) : [];
  let best: [number, number] | null = null;
  let bestD = tol;
  for (const [cx, cy] of corners) {
    const px = x + cx;
    const py = y + cy;
    const dx = snapValue(px, step) - px;
    const dy = snapValue(py, step) - py;
    const d = Math.hypot(dx, dy);
    if (d < bestD) { bestD = d; best = [x + dx, y + dy]; }
  }
  if (best) return best;
  const pull = (v: number, edges: number[], mid: number) => {
    let move = 0;
    let gap = tol;
    for (const off of edges) {
      const p = v + off;
      const d = snapValue(p, step) - p;
      if (Math.abs(d) < gap) { gap = Math.abs(d); move = d; }
    }
    if (gap < tol) return v + move;
    const d = snapValue(v + mid, step) - (v + mid);
    return Math.abs(d) < tol ? v + d : v;
  };
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [pull(x, [Math.min(...xs), Math.max(...xs)], 0), pull(y, [Math.min(...ys), Math.max(...ys)], 0)];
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
    out.push(r, normRot(r + 180));
  }
  return out;
}

function angleGap(a: number, b: number): number {
  const d = Math.abs(normRot(a) - normRot(b));
  return Math.min(d, 360 - d);
}

/** How a bunker turns: in hard steps (Snap on), or free with a few stops it settles on. */
export interface TurnRule {
  /** Hard step in degrees, or 0 for a free turn. */
  step: number;
  /** Angles a free turn settles on when close (15 degree lines for snake beams, set beams' angles). */
  stops: number[];
}

/**
 * Turning rules (Goldy, Dec 12): Snap on = 30 degree steps; Snap off = exact. Snake beams always turn
 * free-hand, settling on 15 degree lines (Snap on) and on any set snake beam's angle.
 */
export function turnRule(typeId: string, snap: boolean, bunkers: PlacedBunker[], selfId?: string): TurnRule {
  const set = setAngleStops(bunkers, typeId, selfId);
  if (FREE_TURN.has(typeId)) return { step: 0, stops: snap ? [...set, ...everyStep(15)] : set };
  return snap ? { step: 30, stops: [] } : { step: 0, stops: set };
}

function everyStep(step: number): number[] {
  const out: number[] = [];
  for (let a = 0; a < 360; a += step) out.push(a);
  return out;
}

/** Where a turn lands under a rule. */
export function turnTo(raw: number, rule: TurnRule): number {
  if (rule.step) return normRot(Math.round(raw / rule.step) * rule.step);
  let best = raw;
  let gap = STOP_PULL;
  for (const s of rule.stops) {
    const g = angleGap(raw, s);
    if (g <= gap) { best = s; gap = g; }
  }
  if (best !== raw) return normRot(best);
  return normRot(Math.round(raw * 2) / 2);
}

/** The next stop clockwise (dir 1) or counter-clockwise (dir -1) for the arrow buttons. */
export function nextStop(rot: number, dir: 1 | -1, rule: TurnRule): number {
  const r = normRot(rot);
  const all = [...rule.stops, ...everyStep(rule.step || 15)];
  let best = Infinity;
  let pick = r;
  for (const s of all) {
    const d = dir === 1 ? normRot(s - r) : normRot(r - s);
    if (d > 0.05 && d < best) { best = d; pick = s; }
  }
  return normRot(pick);
}
