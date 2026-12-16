import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { coneOutline, hiddenGround, type Opp, type SightBlocker } from './sight';

/**
 * Paints what the lit opps see onto field-sized pictures, worked out once per change:
 * - `color`: each opp's own color where they see the ground, dark where a bunker hides it inside their view.
 * - `simple`: one color, like the 2D Sightlines (Goldy liked its simplicity): seen ground lightly brightened,
 *   hidden ground darker. The minimap always uses this one.
 * Ground any one of them can see is never shaded, even inside another one's hidden part.
 */
export const SIGHT_PX_PER_FT = 4;

export function paintSight(outs: { color?: HTMLCanvasElement; simple?: HTMLCanvasElement }, list: Array<Opp & { eye: number }>, blockers: SightBlocker[]) {
  const k = SIGHT_PX_PER_FT;
  const W = FIELD_LENGTH * k;
  const H = FIELD_WIDTH * k;
  const pics = [outs.color, outs.simple].filter((c): c is HTMLCanvasElement => !!c);
  for (const c of pics) {
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    const x = c.getContext('2d')!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, W, H);
  }
  const lit = list.filter((w) => w.on);
  if (!lit.length || !pics.length) return;
  const canvas = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const dark = canvas();
  const d = dark.getContext('2d')!;
  const one = canvas();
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
  // 2. Each view's seen ground (worked out again when painting, so no extra full-size copies are kept).
  const seenOf = (v: (typeof views)[number], fill: string) => {
    o.globalCompositeOperation = 'source-over';
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.clearRect(0, 0, W, H);
    o.setTransform(k, 0, 0, k, 0, 0);
    o.fillStyle = fill;
    o.beginPath();
    path(o, v.cone);
    o.fill();
    o.globalCompositeOperation = 'destination-out';
    o.beginPath();
    for (const p of v.hidden) path(o, p);
    o.fill('nonzero');
    o.globalCompositeOperation = 'source-over';
  };
  // Seen ground of every view together, in white: wipes the dark layer and is the simple look's light part.
  const seen = canvas();
  const s = seen.getContext('2d')!;
  for (const v of views) {
    seenOf(v, '#fff');
    s.drawImage(one, 0, 0);
  }
  d.setTransform(1, 0, 0, 1, 0, 0);
  d.globalCompositeOperation = 'destination-out';
  d.drawImage(seen, 0, 0);
  if (outs.simple) {
    const c = outs.simple.getContext('2d')!;
    c.globalAlpha = 0.5;
    c.drawImage(dark, 0, 0);
    c.globalAlpha = 0.22;
    c.drawImage(seen, 0, 0);
    c.globalAlpha = 1;
  }
  if (outs.color) {
    const c = outs.color.getContext('2d')!;
    c.globalAlpha = 0.5;
    c.drawImage(dark, 0, 0);
    for (const v of views) {
      seenOf(v, v.w.color);
      c.drawImage(one, 0, 0);
    }
    c.globalAlpha = 1;
  }
}
