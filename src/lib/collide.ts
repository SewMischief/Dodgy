import type { BunkerType, PlacedBunker } from './types';
import { footprint, placedHeight, type Footprint } from './library';

export interface Solid {
  x: number; // field feet
  y: number;
  rot: number; // radians
  flip: boolean;
  fp: Footprint;
  height: number;
}

export function makeSolids(bunkers: PlacedBunker[], lib: BunkerType[]): Solid[] {
  const out: Solid[] = [];
  for (const b of bunkers) {
    const t = lib.find((tt) => tt.id === b.typeId);
    if (!t) continue;
    out.push({ x: b.x, y: b.y, rot: (b.rot * Math.PI) / 180, flip: !!b.flip, fp: footprint(t, b.orientation), height: placedHeight(t, b.orientation) });
  }
  return out;
}

/**
 * Keeps a body of radius `pad` (feet) out of every bunker it is not high enough to pass over.
 * px, py are field feet; returns the corrected point.
 */
export function pushOut(px: number, py: number, eye: number, solids: Solid[], pad = 1): [number, number] {
  let x = px;
  let y = py;
  for (const s of solids) {
    if (eye > s.height + 0.5) continue; // flying over the top
    const dx = x - s.x;
    const dy = y - s.y;
    const c = Math.cos(s.rot);
    const sn = Math.sin(s.rot);
    let lx = c * dx + sn * dy;
    let ly = -sn * dx + c * dy;
    if (s.flip) ly = -ly;
    let nx = lx;
    let ny = ly;
    if (s.fp.kind === 'circle') {
      const d = Math.hypot(lx, ly);
      const min = s.fp.r + pad;
      if (d >= min) continue;
      const k = d > 1e-6 ? min / d : 0;
      nx = d > 1e-6 ? lx * k : min;
      ny = d > 1e-6 ? ly * k : 0;
    } else {
      const p = s.fp.pts;
      const n = p.length / 2;
      let inside = false;
      let best = Infinity;
      let cx = 0;
      let cy = 0;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const ax = p[j * 2], ay = p[j * 2 + 1], bx = p[i * 2], by = p[i * 2 + 1];
        if ((by > ly) !== (ay > ly) && lx < ((ax - bx) * (ly - by)) / (ay - by) + bx) inside = !inside;
        const ex = bx - ax, ey = by - ay;
        const tt = Math.max(0, Math.min(1, ((lx - ax) * ex + (ly - ay) * ey) / (ex * ex + ey * ey || 1)));
        const qx = ax + ex * tt, qy = ay + ey * tt;
        const d = Math.hypot(lx - qx, ly - qy);
        if (d < best) {
          best = d;
          cx = qx;
          cy = qy;
        }
      }
      if (!inside && best >= pad) continue;
      // Direction from the nearest edge point out toward us (or straight out if we are inside).
      let ox = lx - cx;
      let oy = ly - cy;
      const len = Math.hypot(ox, oy) || 1;
      ox /= len;
      oy /= len;
      if (inside) {
        ox = -ox;
        oy = -oy;
      }
      nx = cx + ox * pad;
      ny = cy + oy * pad;
    }
    if (s.flip) ny = -ny;
    x = s.x + c * nx - sn * ny;
    y = s.y + sn * nx + c * ny;
  }
  return [x, y];
}
