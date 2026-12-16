import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { coneOutline, hiddenGround, type SightBlocker, type Watcher } from './sight';

/**
 * Paints what the lit watchers see onto one field-sized picture: their color where they can see the ground,
 * and a dark shade inside their view where a bunker hides it. Ground any one of them can see is never shaded,
 * even inside another one's hidden part. The same picture lies on the 3D field and, shrunk, on the minimap,
 * so the two always match. Painted once per change.
 */
export const SIGHT_PX_PER_FT = 4;

export function paintSight(out: HTMLCanvasElement, list: Array<Watcher & { eye: number }>, blockers: SightBlocker[]): boolean {
  const k = SIGHT_PX_PER_FT;
  const W = FIELD_LENGTH * k;
  const H = FIELD_WIDTH * k;
  if (out.width !== W) out.width = W;
  if (out.height !== H) out.height = H;
  const c = out.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W, H);
  const lit = list.filter((w) => w.on);
  if (!lit.length) return false;
  const dark = document.createElement('canvas');
  dark.width = W;
  dark.height = H;
  const d = dark.getContext('2d')!;
  const one = document.createElement('canvas');
  one.width = W;
  one.height = H;
  const o = one.getContext('2d')!;
  const path = (x: CanvasRenderingContext2D, pts: number[]) => {
    x.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]);
    x.closePath();
  };
  const views = lit.map((w) => ({ w, cone: coneOutline(w, w.eye), hidden: hiddenGround(w, w.eye, blockers) }));
  // 1. Hidden ground inside each view, all on one dark layer.
  d.setTransform(k, 0, 0, k, 0, 0);
  for (const v of views) {
    d.save();
    d.beginPath();
    path(d, v.cone);
    d.clip();
    d.fillStyle = '#000';
    d.beginPath();
    for (const p of v.hidden) path(d, p);
    d.fill('nonzero');
    d.restore();
  }
  // 2. Each view's seen ground in its color (worked out twice, so no extra full-size copies are kept):
  // first to wipe it off the dark layer, then to paint it on top.
  const seenOf = (v: (typeof views)[number]) => {
    o.globalCompositeOperation = 'source-over';
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.clearRect(0, 0, W, H);
    o.setTransform(k, 0, 0, k, 0, 0);
    o.fillStyle = v.w.color;
    o.beginPath();
    path(o, v.cone);
    o.fill();
    o.globalCompositeOperation = 'destination-out';
    o.beginPath();
    for (const p of v.hidden) path(o, p);
    o.fill('nonzero');
    o.globalCompositeOperation = 'source-over';
  };
  d.setTransform(1, 0, 0, 1, 0, 0);
  d.globalCompositeOperation = 'destination-out';
  for (const v of views) {
    seenOf(v);
    d.drawImage(one, 0, 0);
  }
  c.globalAlpha = 0.5;
  c.drawImage(dark, 0, 0);
  for (const v of views) {
    seenOf(v);
    c.drawImage(one, 0, 0);
  }
  c.globalAlpha = 1;
  return true;
}
