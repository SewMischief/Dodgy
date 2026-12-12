import type Konva from 'konva';

/**
 * The selected bunker's turn handle, drawn as a turning arrow so it says what it does. Press and hold
 * it, then drag, and it becomes a move cross and moves the whole bunker. Drawn in screen pixels.
 */
export const turnHandle = {
  moving: false,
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

/**
 * Goldy's pick (B, made cleaner): one even arc over the top with a crisp head at each end, so it
 * says "turn either way". Always drawn upright, whatever way the bunker faces.
 */
function twoWayArrow(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number) {
  const r = R * 0.5;
  const y = cy + R * 0.14;
  const lw = R * 0.15;
  const head = R * 0.24;
  // The arc ends where each head starts, so line and head meet cleanly.
  const a0 = Math.PI * (1 + 0.06);
  const a1 = Math.PI * (2 - 0.06);
  const gap = (head * 0.55) / r;
  ctx.lineWidth = lw;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(cx, y, r, a0 + gap, a1 - gap);
  ctx.stroke();
  // Heads point along the arc, down and out at each end.
  const tip = (a: number, dir: 1 | -1) => {
    const tx = cx + Math.cos(a) * r;
    const ty = y + Math.sin(a) * r;
    const t = a + (dir * Math.PI) / 2;
    arrowHead(ctx, tx, ty, t, head);
  };
  tip(a1, 1);
  tip(a0, -1);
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
  // Keep the icon upright on screen.
  ctx.translate(cx, cy);
  ctx.rotate((-shape.getAbsoluteRotation() * Math.PI) / 180);
  ctx.translate(-cx, -cy);
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = turnHandle.moving ? BLUE : ORANGE;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  if (turnHandle.moving) moveCross(ctx, cx, cy, R * 0.58);
  else twoWayArrow(ctx, cx, cy, R);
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
