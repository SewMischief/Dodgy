// Track controls (Dec 16): who a mark belongs to, and "tap a bunker to send the selected player there".
// Pure, so the rules are tested without the screen.

export interface Spot {
  key: string;
  x: number;
  y: number;
  alive: boolean;
}

/** The nearest player still in, within r feet. */
export function nearestPlayer(x: number, y: number, players: Spot[], r: number): Spot | undefined {
  let best: Spot | undefined;
  let bd = r;
  for (const s of players) {
    if (!s.alive) continue;
    const d = Math.hypot(x - s.x, y - s.y);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

/**
 * Who an X (or a star) is over: the player nearest the middle of the mark, never just the player the
 * first stroke happened to start on. When the first stroke dragged someone, they are judged from where
 * they stood before that drag.
 */
export function markTarget(c: [number, number], players: Spot[], r: number, moved?: { key: string; from: [number, number] }): Spot | undefined {
  const where = moved ? players.map((s) => (s.key === moved.key ? { ...s, x: moved.from[0], y: moved.from[1] } : s)) : players;
  return nearestPlayer(c[0], c[1], where, r);
}

/**
 * A second finger came down while the first was on a player, on the glass: the first went from a0 to a1, the second
 * from b0 to b1. Both spreading or closing is a pinch. The first running off while the second rests, or both going
 * the same way, is a player who shot on the move. Undefined = can't tell yet; `done` = the fingers lifted, so decide.
 */
export function twoFingers(a0: [number, number], a1: [number, number], b0: [number, number], b1: [number, number], done = false): 'pinch' | 'run' | undefined {
  const [da, db] = [Math.hypot(a1[0] - a0[0], a1[1] - a0[1]), Math.hypot(b1[0] - b0[0], b1[1] - b0[1])];
  const spread = Math.abs(Math.hypot(a1[0] - b1[0], a1[1] - b1[1]) - Math.hypot(a0[0] - b0[0], a0[1] - b0[1]));
  if (db > 9 && spread > 14) return 'pinch';
  // A pinch's fingers report one after the other, so wait for a clear run before calling it one.
  return da > (done ? 9 : 24) ? 'run' : undefined;
}

export type Outline = { kind: 'circle'; r: number } | { kind: 'poly'; pts: number[] };

/** A bunker as drawn on the field: its spot, turn (degrees, clockwise on screen), flip, and outline. */
export interface PlacedOutline {
  id: string;
  x: number;
  y: number;
  rot: number;
  flip?: boolean;
  outline: Outline;
}

function toLocal(b: PlacedOutline, x: number, y: number): [number, number] {
  const a = (-b.rot * Math.PI) / 180;
  const dx = x - b.x;
  const dy = y - b.y;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  return [lx, b.flip ? -ly : ly];
}

function toWorld(b: PlacedOutline, lx: number, ly0: number): [number, number] {
  const ly = b.flip ? -ly0 : ly0;
  const a = (b.rot * Math.PI) / 180;
  return [b.x + lx * Math.cos(a) - ly * Math.sin(a), b.y + lx * Math.sin(a) + ly * Math.cos(a)];
}

function nearestOnEdge(pts: number[], px: number, py: number): [number, number] {
  let best: [number, number] = [pts[0], pts[1]];
  let bd = Infinity;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const ax = pts[i * 2];
    const ay = pts[i * 2 + 1];
    const bx = pts[((i + 1) % n) * 2];
    const by = pts[((i + 1) % n) * 2 + 1];
    const vx = bx - ax;
    const vy = by - ay;
    const L = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L));
    const qx = ax + vx * t;
    const qy = ay + vy * t;
    const d = Math.hypot(px - qx, py - qy);
    if (d < bd) {
      bd = d;
      best = [qx, qy];
    }
  }
  return best;
}

function inPoly(pts: number[], x: number, y: number): boolean {
  let inside = false;
  const n = pts.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2];
    const yi = pts[i * 2 + 1];
    const xj = pts[j * 2];
    const yj = pts[j * 2 + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** How far a point is outside a bunker (0 or less = on or inside it). */
function gapTo(b: PlacedOutline, x: number, y: number): number {
  const [lx, ly] = toLocal(b, x, y);
  if (b.outline.kind === 'circle') return Math.hypot(lx, ly) - b.outline.r;
  if (inPoly(b.outline.pts, lx, ly)) return 0;
  const [qx, qy] = nearestOnEdge(b.outline.pts, lx, ly);
  return Math.hypot(lx - qx, ly - qy);
}

/** The bunker under a tap, with a little slack (pad feet) so a fingertip on its edge still counts. */
export function bunkerAt(x: number, y: number, bunkers: PlacedOutline[], pad = 1): PlacedOutline | undefined {
  let best: PlacedOutline | undefined;
  let bd = pad;
  for (const b of bunkers) {
    const g = gapTo(b, x, y);
    if (g <= bd) {
      bd = g;
      best = b;
    }
  }
  return best;
}

/**
 * Where a player sent to a bunker ends up: tucked against the side of it they came from, gap feet off
 * its edge (so they stand behind it, not inside it).
 */
export function runSpot(b: PlacedOutline, from: [number, number], gap = 1.6): [number, number] {
  const [px, py] = toLocal(b, from[0], from[1]);
  let q: [number, number];
  if (b.outline.kind === 'circle') {
    const d = Math.hypot(px, py) || 1;
    q = [(px / d) * b.outline.r, (py / d) * b.outline.r];
  } else q = nearestOnEdge(b.outline.pts, px, py);
  let ox = px - q[0];
  let oy = py - q[1];
  let L = Math.hypot(ox, oy);
  if (L < 1e-6) {
    // Coming from right on the edge: step straight out from the middle.
    ox = q[0];
    oy = q[1];
    L = Math.hypot(ox, oy) || 1;
  }
  return toWorld(b, q[0] + (ox / L) * gap, q[1] + (oy / L) * gap);
}
