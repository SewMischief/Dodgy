import { FIELD_LENGTH, FIELD_WIDTH } from './types.ts';
import { fogClumps } from './fogGround.ts';
import { BODY_UP, coneOutline, hiddenPieces, type Opp, type SightBlocker } from './sight.ts';

/**
 * Paints what the lit opps see onto field-sized pictures, worked out once per change:
 * - `color`: each opp's own color where they see the ground, dark where a bunker hides it inside their view.
 * - `simple`: one color, like the 2D Sightlines (Goldy liked its simplicity): seen ground lightly brightened,
 *   hidden ground darker. The minimap always uses this one.
 * Ground any one of them can see is never shaded, even inside another one's hidden part.
 */
export const SIGHT_PX_PER_FT = 4;

const path = (x: CanvasRenderingContext2D, pts: number[]) => {
  x.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]);
  x.closePath();
};

const fillAll = (x: CanvasRenderingContext2D, groups: number[][][]) => {
  for (const g of groups) {
    x.beginPath();
    for (const p of g) path(x, p);
    x.fill('nonzero');
  }
};

export function paintSight(outs: { color?: HTMLCanvasElement; simple?: HTMLCanvasElement }, list: Array<Opp & { eye: number }>, blockers: SightBlocker[]) {
  const k = SIGHT_PX_PER_FT;
  const W = FIELD_LENGTH * k;
  const H = FIELD_WIDTH * k;
  const pics = [outs.color, outs.simple].filter((c): c is HTMLCanvasElement => !!c);
  for (const c of pics) {
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    const x = c.getContext('2d')!;
    // The fog and lit looks (paintZone) paint on the same picture, and leave it set to add colors up.
    x.globalCompositeOperation = 'source-over';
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
  const views = lit.map((w) => ({ w, cone: coneOutline(w, w.eye), hidden: hiddenPieces(w, w.eye, blockers) }));
  // 1. Hidden ground inside each view, all on one dark layer.
  d.setTransform(k, 0, 0, k, 0, 0);
  for (const v of views) {
    d.save();
    d.beginPath();
    path(d, v.cone);
    d.clip();
    d.fillStyle = '#000';
    fillAll(d, v.hidden);
    d.restore();
  }
  // 2. Each view's seen ground (worked out again when painting, so no extra full-size copies are kept).
  const seenOf = (v: (typeof views)[number]) => {
    o.globalCompositeOperation = 'source-over';
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.clearRect(0, 0, W, H);
    o.setTransform(k, 0, 0, k, 0, 0);
    o.fillStyle = '#fff';
    o.beginPath();
    path(o, v.cone);
    o.fill();
    o.globalCompositeOperation = 'destination-out';
    fillAll(o, v.hidden);
    o.globalCompositeOperation = 'source-over';
  };
  // Seen ground of every view together, in white: wipes the dark layer and is the simple look's light part.
  const seen = canvas();
  const s = seen.getContext('2d')!;
  const c = outs.color?.getContext('2d');
  if (c) c.globalAlpha = 0.5;
  for (const v of views) {
    seenOf(v);
    s.drawImage(one, 0, 0);
    if (!c) continue;
    // The same ground in this opp's own color.
    o.globalCompositeOperation = 'source-in';
    o.fillStyle = v.w.color;
    o.fillRect(0, 0, FIELD_LENGTH, FIELD_WIDTH);
    c.drawImage(one, 0, 0);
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
  if (c) {
    // Under the colors: only where no one sees.
    c.globalCompositeOperation = 'destination-over';
    c.drawImage(dark, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }
}

/**
 * The fog and lit looks (Goldy's SH-G and SH-I): where on the field any lit opp could see you, standing as tall as you do
 * now, with your eyes `head` feet up. Same rule as the SEES YOU, HEAD, and HIDDEN markers. It isn't a picture to look at but
 * three layers in one: green = they see at least your head, red = they see your body too, blue = the fog's clumps.
 * sight3d.ts turns it into fog or lit ground. The edges are soft over 9 inches, so halfway is the exact edge.
 */
export function paintZone(out: HTMLCanvasElement, list: Array<Opp & { eye: number }>, blockers: SightBlocker[], head: number) {
  const k = SIGHT_PX_PER_FT;
  const W = FIELD_LENGTH * k;
  const H = FIELD_WIDTH * k;
  if (out.width !== W) out.width = W;
  if (out.height !== H) out.height = H;
  const x = out.getContext('2d')!;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = 1;
  x.drawImage(fogClumps(W, H), 0, 0);
  const one = document.createElement('canvas');
  one.width = W;
  one.height = H;
  const o = one.getContext('2d')!;
  x.globalCompositeOperation = 'lighter';
  x.globalAlpha = 0.25;
  for (const w of list) {
    if (!w.on) continue;
    const cone = coneOutline(w, w.eye);
    for (const [up, fill] of [[head, '#0f0'], [head * BODY_UP, '#f00']] as const) {
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.clearRect(0, 0, W, H);
      o.setTransform(k, 0, 0, k, 0, 0);
      o.fillStyle = fill;
      o.beginPath();
      path(o, cone);
      o.fill();
      o.globalCompositeOperation = 'destination-out';
      fillAll(o, hiddenPieces(w, w.eye, blockers, undefined, up));
      o.globalCompositeOperation = 'source-over';
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) x.drawImage(one, dx, dy);
    }
  }
}
