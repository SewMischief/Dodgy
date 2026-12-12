import type Konva from 'konva';

/**
 * The selected bunker's turn handle, drawn as a turning arrow so it says what it does. Press and hold
 * it, then drag, and it becomes a move cross and moves the whole bunker. Drawn in screen pixels.
 */
export const turnHandle = {
  moving: false,
  /** Which arrow design to draw (Goldy is picking one). */
  design: 'A' as 'A' | 'B' | 'C',
};

const ORANGE = '#f2552c';
const BLUE = '#1e6ff2';

function arrowHead(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(ang) * s, y + Math.sin(ang) * s);
  ctx.lineTo(x + Math.cos(ang + 2.4) * s, y + Math.sin(ang + 2.4) * s);
  ctx.lineTo(x + Math.cos(ang - 2.4) * s, y + Math.sin(ang - 2.4) * s);
  ctx.closePath();
  ctx.fill();
}

/** A curved arrow along a circle from a0 to a1 (radians, clockwise), with a head at the end (and the start if both). */
function arcArrow(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, a0: number, a1: number, both: boolean, lw: number) {
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1);
  ctx.stroke();
  const head = lw * 1.9;
  arrowHead(ctx, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, a1 + Math.PI / 2, head);
  if (both) arrowHead(ctx, cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, a0 - Math.PI / 2, head);
}

function moveCross(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.lineWidth = r * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.stroke();
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    arrowHead(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, a, r * 0.38);
  }
}

export function drawTurnHandle(con: Konva.Context, shape: Konva.Shape) {
  const ctx = con._context;
  const w = shape.width();
  const h = shape.height();
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(w, h) / 2;
  ctx.save();
  const light = turnHandle.design === 'C' && !turnHandle.moving;
  // Disk with a white rim, so it reads on grass, on photos, and on bunkers.
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = turnHandle.moving ? BLUE : light ? '#ffffff' : ORANGE;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = light ? ORANGE : '#ffffff';
  ctx.stroke();
  const ink = light ? ORANGE : '#ffffff';
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  const r = R * 0.52;
  if (turnHandle.moving) moveCross(ctx, cx, cy, R * 0.58);
  else if (turnHandle.design === 'A') arcArrow(ctx, cx, cy, r, -Math.PI * 0.95, Math.PI * 0.55, false, R * 0.17);
  else if (turnHandle.design === 'B') arcArrow(ctx, cx, cy + r * 0.45, r * 1.05, -Math.PI * 0.86, -Math.PI * 0.14, true, R * 0.16);
  else {
    arcArrow(ctx, cx, cy, r, -Math.PI * 0.9, -Math.PI * 0.2, false, R * 0.15);
    arcArrow(ctx, cx, cy, r, Math.PI * 0.1, Math.PI * 0.8, false, R * 0.15);
  }
  ctx.restore();
}

/** The finger target: the whole disk, a little bigger than it looks. */
export function hitTurnHandle(con: Konva.Context, shape: Konva.Shape) {
  const w = shape.width();
  const h = shape.height();
  con.beginPath();
  con.arc(w / 2, h / 2, Math.min(w, h) / 2 + 6, 0, Math.PI * 2);
  con.closePath();
  con.fillStrokeShape(shape);
}
