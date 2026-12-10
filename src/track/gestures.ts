// Simple shape recognition for strokes drawn on the field: X (two crossing lines), star, circle, line.

export interface Stroke {
  pts: number[]; // flat x,y in field feet
  t0: number;
  t1: number;
}

export type StrokeShape = 'line' | 'circle' | 'star' | 'scribble';

export function pathLength(pts: number[]): number {
  let L = 0;
  for (let i = 2; i < pts.length; i += 2) L += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
  return L;
}

export function bbox(pts: number[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]);
    x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]);
    y1 = Math.max(y1, pts[i + 1]);
  }
  return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}

/** Resample to evenly spaced points so corner counting is not fooled by finger speed. */
function resample(pts: number[], step: number): number[] {
  if (pts.length < 4) return pts.slice();
  const out = [pts[0], pts[1]];
  let px = pts[0];
  let py = pts[1];
  let carry = 0;
  for (let i = 2; i < pts.length; i += 2) {
    const x = pts[i];
    const y = pts[i + 1];
    let seg = Math.hypot(x - px, y - py);
    while (carry + seg >= step && seg > 0) {
      const k = (step - carry) / seg;
      px = px + (x - px) * k;
      py = py + (y - py) * k;
      out.push(px, py);
      seg = Math.hypot(x - px, y - py);
      carry = 0;
    }
    carry += seg;
    px = x;
    py = y;
  }
  return out;
}

function sharpTurns(pts: number[]): number {
  const L = pathLength(pts);
  const r = resample(pts, Math.max(0.4, L / 60));
  let turns = 0;
  let cooldown = 0;
  const k = 3;
  for (let i = k * 2; i < r.length - k * 2; i += 2) {
    if (cooldown > 0) {
      cooldown--;
      continue;
    }
    const ax = r[i] - r[i - k * 2];
    const ay = r[i + 1] - r[i - k * 2 + 1];
    const bx = r[i + k * 2] - r[i];
    const by = r[i + k * 2 + 1] - r[i + 1];
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (!la || !lb) continue;
    const cos = (ax * bx + ay * by) / (la * lb);
    if (cos < -0.3) {
      turns++;
      cooldown = k;
    }
  }
  return turns;
}

function selfCrossings(pts: number[]): number {
  const r = resample(pts, Math.max(0.5, pathLength(pts) / 50));
  let n = 0;
  for (let i = 0; i < r.length - 2; i += 2) {
    for (let j = i + 4; j < r.length - 2; j += 2) {
      if (segX(r[i], r[i + 1], r[i + 2], r[i + 3], r[j], r[j + 1], r[j + 2], r[j + 3])) n++;
    }
  }
  return n;
}

export function segX(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): [number, number] | null {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [ax + t * (bx - ax), ay + t * (by - ay)];
}

export function classify(pts: number[]): StrokeShape {
  const L = pathLength(pts);
  if (pts.length < 4 || L < 1) return 'scribble';
  const n = pts.length;
  const chord = Math.hypot(pts[n - 2] - pts[0], pts[n - 1] - pts[1]);
  if (chord / L > 0.82) return 'line';
  const turns = sharpTurns(pts);
  const crosses = selfCrossings(pts);
  if (turns >= 4 && crosses >= 2) return 'star';
  const b = bbox(pts);
  const closed = chord < Math.max(3, L * 0.22);
  const round = Math.min(b.w, b.h) > Math.max(b.w, b.h) * 0.45;
  if (closed && round && turns <= 2) return 'circle';
  if (turns >= 4) return 'star';
  return 'scribble';
}

/** Where two straight-ish strokes cross, if they do (an X). */
export function crossing(a: number[], b: number[]): [number, number] | null {
  const na = a.length;
  const nb = b.length;
  // Use the full stroke, so slightly curved X strokes still count.
  for (let i = 0; i < na - 2; i += 2) {
    for (let j = 0; j < nb - 2; j += 2) {
      const p = segX(a[i], a[i + 1], a[i + 2], a[i + 3], b[j], b[j + 1], b[j + 2], b[j + 3]);
      if (p) {
        // Strokes should cross at a real angle, not run along each other.
        const ang = (x0: number, y0: number, x1: number, y1: number) => Math.atan2(y1 - y0, x1 - x0);
        const t1 = ang(a[0], a[1], a[na - 2], a[na - 1]);
        const t2 = ang(b[0], b[1], b[nb - 2], b[nb - 1]);
        let d = Math.abs(t1 - t2) % Math.PI;
        if (d > Math.PI / 2) d = Math.PI - d;
        if (d > 0.5) return p;
        return null;
      }
    }
  }
  return null;
}

export function centroid(pts: number[]): [number, number] {
  let x = 0;
  let y = 0;
  const n = pts.length / 2;
  for (let i = 0; i < pts.length; i += 2) {
    x += pts[i];
    y += pts[i + 1];
  }
  return [x / n, y / n];
}

/** Thin out a traced route so it is light to store. */
export function thin(pts: number[], minGap = 1.2): number[] {
  if (pts.length < 4) return pts.slice();
  const out = [pts[0], pts[1]];
  for (let i = 2; i < pts.length; i += 2) {
    if (Math.hypot(pts[i] - out[out.length - 2], pts[i + 1] - out[out.length - 1]) >= minGap) out.push(pts[i], pts[i + 1]);
  }
  const n = pts.length;
  if (out[out.length - 2] !== pts[n - 2] || out[out.length - 1] !== pts[n - 1]) out.push(pts[n - 2], pts[n - 1]);
  return out;
}
