import type { BunkerType, Layout, Orientation, PlacedBunker, Settings } from './types';
import { DEFAULT_LIBRARY, footprint, footprintRadius, startRot, tiltShape, wedgeBox } from './library';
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
  // Block-look bunkers line up by their real box, not the puffed base that hangs past it.
  const f = tiltShape(t, o) ? wedgeBox(t, o) : footprint(t, o);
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

/** How far inside a rounded box corner the snap point sits, in feet (about 3 inches). */
export const CORNER_TUCK = 0.25;
/**
 * Bunkers whose snap corners Goldy set at a different tuck (ft, along the length then across it).
 * Mini wall (Dec 12): 1 in in from the drawn ends, 2 in in from the drawn sides, to meet the 3D wall.
 */
/**
 * One-off nudges (ft, bunker's own frame) for single corners of boxy bunkers, keyed by id and pose,
 * where Goldy lined up each 3D corner on its dot separately (Dec 15).
 */
const CORNER_NUDGE: Record<string, Array<[number, number]>> = {
  'wedge:lying': [[-0.8 / 12, 3.5 / 12], [-6.1 / 12, 6.5 / 12], [-4.7 / 12, -5.7 / 12], [-1.4 / 12, -3.9 / 12]],
};
const CORNER_TUCK_BY_ID: Record<string, [number, number]> = { miniwall: [2 / 12, 3 / 12], giantwedge: [4 / 12, 4 / 12], maya: [5 / 12, 5 / 12] };
/**
 * Cakes have a front (corner 2) and a back (corners 1 to 3, lined up by its middle). Each cake's snap
 * points were walked in by Goldy on the zoomed grid (Dec 12), in feet, in the cake's own frame:
 * pt2 = front corner nudge, pt3 = corner 3 nudge, midSide = back middle slide toward corner 3,
 * midBack = back middle shift away from the front.
 */
const CAKE_FIT: Record<string, { pt2: [number, number]; pt3: [number, number]; midSide: number; midBack: number }> = {
  cake: { pt2: [-0.5, -2 / 12], pt3: [-0.81, 0.133], midSide: 3 / 12, midBack: 5 / 12 },
};
/**
 * Cakes that share another cake's footprint: they use its walked-in points, scaled to their size
 * (Goldy, Dec 12), plus their own small nudges along the front-to-back line (ft): frontBack = front corner
 * moved toward the back, midFront = back middle moved toward the front.
 */
const CAKE_LIKE: Record<string, { like: string; frontBack: number; midFront: number }> = {
  tallcake: { like: 'cake', frontBack: 2 / 12, midFront: 2 / 12 },
};

/**
 * The turn (degrees) that points a cake's front corner (corner 2) straight at the other team (+x):
 * the line from the middle of the back to corner 2 runs along the grid (Goldy, Dec 12), so with the
 * back middle on a crossing, corner 2 sits on the same grid line. Null for bunkers without a front.
 */
export function frontRot(t: BunkerType | undefined): number | null {
  if (!t || !(CAKE_FIT[t.id] || CAKE_LIKE[t.id])) return null;
  const [, , p2, mid] = cornerPoints(t, 'upright', 0);
  return normRot((-Math.atan2(p2[1] - mid[1], p2[0] - mid[0]) * 180) / Math.PI);
}

/**
 * Where the snap point sits from each drawn corner (ft, bunker's own frame, corners in outline order):
 * on the visible rounded tip of the drawing rather than the sharp math corner (Goldy, Dec 12).
 */
const CORNER_INSET: Record<string, Array<[number, number]>> = {
  dorito: [[-4 / 12, 0], [2 / 12, -4 / 12], [2 / 12, 4 / 12]],
  babydorito: [[-3 / 12, 0], [-1 / 12, -5 / 12], [-1 / 12, 5 / 12]],
};

/** Shapes whose 3D-file outline is a rounded box: their corners are the corners of that box. */
const BOXY = new Set(['box', 'wall', 'giantwedge', 'wing', 'pyramid', 'startbase']);

/**
 * The middle of a bunker's flat back (Goldy, Dec 13: every bunker with a flat back gets one, a common
 * spot to line up). Triangles: the side across from the tip. Boxes: the side toward its own back line
 * (the bunker's -x side; symmetrical bunkers just use that one). Cakes already have theirs in their
 * corners, and round shapes and snake beams have none. Same frame and turn as cornerPoints.
 */
function backPoint(t: BunkerType, o: Orientation, rot: number, flip?: boolean): [number, number] | null {
  if (CAKE_FIT[t.id] || CAKE_LIKE[t.id] || t.shape === 'triprism') return null;
  const pts = cornerPoints(t, o, 0, false);
  let local: [number, number] | null = null;
  if (pts.length === 3) {
    // The tip is the corner farthest from the middle of the other two.
    let best = -1;
    for (let i = 0; i < 3; i++) {
      const a = pts[(i + 1) % 3];
      const b = pts[(i + 2) % 3];
      const m: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const d = Math.hypot(pts[i][0] - m[0], pts[i][1] - m[1]);
      if (d > best) { best = d; local = m; }
    }
  } else if (pts.length === 4 && BOXY.has(t.shape)) {
    const x0 = Math.min(...pts.map((p) => p[0]));
    const ys = pts.map((p) => p[1]);
    local = [x0, (Math.min(...ys) + Math.max(...ys)) / 2];
  }
  if (!local) return null;
  const a = (rot * Math.PI) / 180;
  const c = Math.cos(a);
  const sn = Math.sin(a);
  const ly = flip ? -local[1] : local[1];
  return [local[0] * c - ly * sn, local[0] * sn + ly * c];
}

/** A bunker's real corners on the field (none for round shapes and snake beams). */
function cornerPoints(t: BunkerType, o: Orientation, rot: number, flip?: boolean): Array<[number, number]> {
  const f = tiltShape(t, o) ? wedgeBox(t, o) : footprint(t, o);
  if (f.kind !== 'poly') return [];
  let local: Array<[number, number]> = [];
  if (f.pts.length <= 16) {
    const inset = CORNER_INSET[t.id];
    for (let i = 0; i < f.pts.length; i += 2) {
      const [nx, ny] = inset?.[i / 2] ?? [0, 0];
      local.push([f.pts[i] + nx, f.pts[i + 1] + ny]);
    }
  }
  else if (BOXY.has(t.shape)) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < f.pts.length; i += 2) {
      x0 = Math.min(x0, f.pts[i]); x1 = Math.max(x1, f.pts[i]);
      y0 = Math.min(y0, f.pts[i + 1]); y1 = Math.max(y1, f.pts[i + 1]);
    }
    // The vinyl corners are rounded, so the snap point sits a little inside the box corner: the rounded
    // corner then reaches the grid crossing and overlaps it slightly (Goldy, Dec 12).
    const [tx, ty] = CORNER_TUCK_BY_ID[t.id] ?? [CORNER_TUCK, CORNER_TUCK];
    const dx = Math.min(tx, (x1 - x0) / 4, (y1 - y0) / 4);
    const dy = Math.min(ty, (x1 - x0) / 4, (y1 - y0) / 4);
    local = [[x0 + dx, y0 + dy], [x1 - dx, y0 + dy], [x1 - dx, y1 - dy], [x0 + dx, y1 - dy]];
    const nudge = CORNER_NUDGE[t.id + ':' + o];
    if (nudge) local = local.map(([x, y], i) => [x + (nudge[i]?.[0] ?? 0), y + (nudge[i]?.[1] ?? 0)] as [number, number]);
  } else if (t.shape === 'triprism' && CAKE_LIKE[t.id]) {
    const { like: likeId, frontBack, midFront } = CAKE_LIKE[t.id];
    const like = DEFAULT_LIBRARY.find((x) => x.id === likeId);
    if (like) {
      const k = t.length / like.length;
      local = cornerPoints(like, 'upright', 0).map(([x, y]) => [x * k, y * k] as [number, number]);
      const [, , front, mid] = local;
      const ax = mid[0] - front[0], ay = mid[1] - front[1], an = Math.hypot(ax, ay) || 1;
      local[2] = [front[0] + (ax / an) * frontBack, front[1] + (ay / an) * frontBack];
      local[3] = [mid[0] - (ax / an) * midFront, mid[1] - (ay / an) * midFront];
    }
  } else if (t.shape === 'triprism') {
    // Cakes: the tip and the two back corners (the widest points), each tucked in toward the middle
    // like the box corners, since the vinyl corners are rounded.
    let tip = 0, left = 0, right = 0;
    for (let i = 0; i < f.pts.length; i += 2) {
      if (f.pts[i] > f.pts[tip]) tip = i;
      if (f.pts[i + 1] > f.pts[left + 1]) left = i;
      if (f.pts[i + 1] < f.pts[right + 1]) right = i;
    }
    const fit = CAKE_FIT[t.id];
    local = [tip, left, right].map((i) => {
      const x = f.pts[i], y = f.pts[i + 1];
      const n = Math.hypot(x, y) || 1;
      const [bx, by] = fit && i === right ? fit.pt2 : [0, 0];
      return [x - (x / n) * CORNER_TUCK + bx, y - (y / n) * CORNER_TUCK + by] as [number, number];
    });
    if (fit) {
      // The back middle: halfway between corners 1 and 3, slid along the back, then pushed back.
      const ex = local[1][0] - local[0][0], ey = local[1][1] - local[0][1], en = Math.hypot(ex, ey) || 1;
      const mid: [number, number] = [
        (local[0][0] + local[1][0]) / 2 + (ex / en) * fit.midSide,
        (local[0][1] + local[1][1]) / 2 + (ey / en) * fit.midSide,
      ];
      const ax = mid[0] - local[2][0], ay = mid[1] - local[2][1], an = Math.hypot(ax, ay) || 1;
      local.push([mid[0] + (ax / an) * fit.midBack, mid[1] + (ay / an) * fit.midBack]);
      local[1] = [local[1][0] + fit.pt3[0], local[1][1] + fit.pt3[1]];
    }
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
export function magnetSnap(x: number, y: number, t: BunkerType | undefined, o: Orientation, rot: number, flip: boolean | undefined, step: number, edges = true): [number, number] {
  const tol = Math.min(MAGNET_FT, step * 0.4);
  const pts = t ? alignPoints(t, o, rot, flip) : [[0, 0] as [number, number]];
  const corners = t ? cornerPoints(t, o, rot, flip) : [];
  // The field also lines up the middle of a flat back.
  const back = t && !edges ? backPoint(t, o, rot, flip) : null;
  if (back) corners.push(back);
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
  // The field (Goldy, Dec 13): corners only, no pull toward grid lines.
  if (!edges) return [x, y];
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

/** How close a snap corner must be to a grid crossing to count as lined up (feet, about half an inch). */
export const ALIGN_TOL = 0.05;

/** The grid crossings a bunker's corners sit on exactly (for the green glow under a lined-up corner). */
export function alignedCrossings(t: BunkerType, b: Pick<PlacedBunker, 'x' | 'y' | 'rot' | 'orientation' | 'flip'>, step: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [cx, cy] of cornerPoints(t, b.orientation, b.rot, b.flip)) {
    const px = b.x + cx;
    const py = b.y + cy;
    const gx = snapValue(px, step);
    const gy = snapValue(py, step);
    if (Math.hypot(gx - px, gy - py) <= ALIGN_TOL) out.push([gx, gy]);
  }
  return out;
}

/**
 * Straight edges that lie on a grid line: two neighboring corners on the same line (Goldy, Dec 12,
 * pick D: a thin green line with a soft glow under the edge). Each is [x1, y1, x2, y2] on the grid.
 */
export function alignedEdges(t: BunkerType, b: Pick<PlacedBunker, 'x' | 'y' | 'rot' | 'orientation' | 'flip'>, step: number): Array<[number, number, number, number]> {
  const pts = cornerPoints(t, b.orientation, b.rot, b.flip).map(([cx, cy]) => [b.x + cx, b.y + cy] as [number, number]);
  const out: Array<[number, number, number, number]> = [];
  if (pts.length < 2) return out;
  const on = (v: number) => Math.abs(snapValue(v, step) - v) <= ALIGN_TOL;
  for (let i = 0; i < pts.length; i++) {
    if (pts.length === 2 && i === 1) break;
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    if (Math.abs(ax - bx) <= ALIGN_TOL && on(ax) && Math.abs(ay - by) > ALIGN_TOL) {
      const x = snapValue(ax, step);
      out.push([x, ay, x, by]);
    } else if (Math.abs(ay - by) <= ALIGN_TOL && on(ay) && Math.abs(ax - bx) > ALIGN_TOL) {
      const y = snapValue(ay, step);
      out.push([ax, y, bx, y]);
    }
  }
  return out;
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
  const front = frontRot(type);
  // A bunker with a front faces the other team: +x on our half, -x past the 50.
  const rot = front === null ? startRot(type) : normRot(front + (x > CENTER_X ? 180 : 0));
  if (settings.snap) [px, py] = magnetSnap(px, py, type, type.orientations[0], rot, false, settings.snapStep);
  [px, py] = clampToField(px, py);
  const a: PlacedBunker = { id: newId(), typeId: type.id, x: px, y: py, rot, orientation: type.orientations[0] };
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
        if ('over' in patch) tp.over = patch.over;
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
  /** Where the hard steps start, so a bunker with a front keeps it on the grid lines. */
  base: number;
  /** Angles a free turn settles on when close (15 degree lines for snake beams, set beams' angles). */
  stops: number[];
}

/**
 * Turning rules (Goldy, Dec 12): Snap on = 30 degree steps; Snap off = exact. Snake beams always turn
 * free-hand, settling on 15 degree lines (Snap on) and on any set snake beam's angle.
 */
export function turnRule(typeId: string, snap: boolean, bunkers: PlacedBunker[], selfId?: string): TurnRule {
  const set = setAngleStops(bunkers, typeId, selfId);
  if (FREE_TURN.has(typeId)) return { step: 0, base: 0, stops: snap ? [...set, ...everyStep(15)] : set };
  const front = frontRot(DEFAULT_LIBRARY.find((t) => t.id === typeId));
  const flip = bunkers.find((b) => b.id === selfId)?.flip;
  const base = front === null ? 0 : normRot(flip ? 180 - front : front) % 30;
  return snap ? { step: 30, base, stops: [] } : { step: 0, base: 0, stops: set };
}

export function everyStep(step: number, base = 0): number[] {
  const out: number[] = [];
  for (let a = base; a < 360; a += step) out.push(a);
  return out;
}

/** Where a turn lands under a rule. */
export function turnTo(raw: number, rule: TurnRule): number {
  if (rule.step) return normRot(Math.round((raw - rule.base) / rule.step) * rule.step + rule.base);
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
  const all = [...rule.stops, ...everyStep(rule.step || 15, rule.step ? rule.base : 0)];
  let best = Infinity;
  let pick = r;
  for (const s of all) {
    const d = dir === 1 ? normRot(s - r) : normRot(r - s);
    if (d > 0.05 && d < best) { best = d; pick = s; }
  }
  return normRot(pick);
}

/** How close (in feet) a snake beam must come to a neighbor before Snap makes them touch (Goldy). */
export const TOUCH_FT = 1.5;

/** A bunker's outline on the field, as [x, y] points (round bunkers as 16 points). */
export function worldOutline(t: BunkerType, o: Orientation, x: number, y: number, rot: number, flip?: boolean): Array<[number, number]> {
  const f = footprint(t, o);
  const local: Array<[number, number]> = [];
  if (f.kind === 'circle') for (let i = 0; i < 16; i++) local.push([Math.cos((i * Math.PI) / 8) * f.r, Math.sin((i * Math.PI) / 8) * f.r]);
  else for (let i = 0; i < f.pts.length; i += 2) local.push([f.pts[i], f.pts[i + 1]]);
  const a = (rot * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return local.map(([lx, ly0]) => {
    const ly = flip ? -ly0 : ly0;
    return [x + lx * c - ly * s, y + lx * s + ly * c];
  });
}

function inside(p: [number, number], poly: Array<[number, number]>): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Shortest move that brings poly A onto poly B: [dx, dy, distance]. */
function gapBetween(A: Array<[number, number]>, B: Array<[number, number]>): [number, number, number] {
  let best: [number, number, number] = [0, 0, Infinity];
  const test = (P: Array<[number, number]>, Q: Array<[number, number]>, sign: number) => {
    for (const p of P) {
      for (let i = 0; i < Q.length; i++) {
        const q0 = Q[i];
        const q1 = Q[(i + 1) % Q.length];
        const ex = q1[0] - q0[0];
        const ey = q1[1] - q0[1];
        const len2 = ex * ex + ey * ey || 1;
        const k = Math.max(0, Math.min(1, ((p[0] - q0[0]) * ex + (p[1] - q0[1]) * ey) / len2));
        const dx = q0[0] + ex * k - p[0];
        const dy = q0[1] + ey * k - p[1];
        const d = Math.hypot(dx, dy);
        if (d < best[2]) best = [dx * sign, dy * sign, d];
      }
    }
  };
  test(A, B, 1);
  test(B, A, -1);
  return best;
}

/**
 * Snake beams are often joined to the bunker next to them (Goldy): with Snap on, a snake beam that
 * comes within TOUCH_FT of a neighbor slides over to touch it. Already touching or overlapping: left alone.
 */
export function touchNeighbor(b: Pick<PlacedBunker, 'id' | 'typeId' | 'orientation' | 'rot' | 'flip'>, x: number, y: number, layout: Layout, library: BunkerType[]): [number, number] {
  if (b.typeId !== 'snake') return [x, y];
  const t = library.find((l) => l.id === b.typeId);
  if (!t) return [x, y];
  const A = worldOutline(t, b.orientation, x, y, b.rot, b.flip);
  const reach = Math.max(...A.map(([px, py]) => Math.hypot(px - x, py - y))) + TOUCH_FT;
  let best: [number, number, number] = [0, 0, TOUCH_FT];
  for (const o of layout.bunkers) {
    if (o.id === b.id) continue;
    const ot = library.find((l) => l.id === o.typeId);
    if (!ot || Math.hypot(o.x - x, o.y - y) > reach + footprintRadius(ot, o.orientation)) continue;
    const B = worldOutline(ot, o.orientation, o.x, o.y, o.rot, o.flip);
    if (A.some((p) => inside(p, B)) || B.some((p) => inside(p, A))) return [x, y];
    const g = gapBetween(A, B);
    if (g[2] < best[2]) best = g;
  }
  return best[2] < TOUCH_FT ? [x + best[0], y + best[1]] : [x, y];
}


/**
 * The field's snap points on the ground (Goldy, Dec 13): each corner and the middle of a flat back, in field
 * feet, and whether it sits on a grid crossing (it glows green then).
 */
export function cornerMarks(t: BunkerType, b: Pick<PlacedBunker, 'x' | 'y' | 'rot' | 'orientation' | 'flip'>, step: number): Array<{ x: number; y: number; on: boolean }> {
  const pts = cornerPoints(t, b.orientation, b.rot, b.flip);
  const back = backPoint(t, b.orientation, b.rot, b.flip);
  if (back) pts.push(back);
  return pts.map(([cx, cy]) => {
    const x = b.x + cx;
    const y = b.y + cy;
    return { x, y, on: Math.hypot(snapValue(x, step) - x, snapValue(y, step) - y) <= ALIGN_TOL };
  });
}
