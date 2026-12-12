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
 * Goldy's pick (Dec 12): two arrows chasing each other around the handle (a modern "turn" icon),
 * curved along the handle's own circle, with open right-angle heads whose points sit on that circle.
 */
function turnArrows(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number) {
  const span = 125;
  const r = R * 0.52;
  const leg = R * 0.24;
  ctx.lineWidth = R * 0.1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const off of [0, 180]) {
    const a0 = ((180 + (180 - span) / 2 + off) * Math.PI) / 180;
    const a1 = a0 + (span * Math.PI) / 180;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.stroke();
    const tx = cx + Math.cos(a1) * r;
    const ty = cy + Math.sin(a1) * r;
    const back = a1 - (leg * 0.8) / r;
    const ang = Math.atan2(cy + Math.sin(back) * r - ty, cx + Math.cos(back) * r - tx);
    ctx.beginPath();
    ctx.moveTo(tx + Math.cos(ang + Math.PI / 4) * leg, ty + Math.sin(ang + Math.PI / 4) * leg);
    ctx.lineTo(tx, ty);
    ctx.lineTo(tx + Math.cos(ang - Math.PI / 4) * leg, ty + Math.sin(ang - Math.PI / 4) * leg);
    ctx.stroke();
  }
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
  else turnArrows(ctx, cx, cy, R);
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
