// The slide for one shot: what the player sees, the layout from above, the flight from the side to true scale, the
// numbers, and where to aim. One page, the size and colors of Dodgy's other slides.
import { uiFont } from '../lib/font';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { SLIDE_H, SLIDE_W, type Rect } from '../slides/layout';
import { aimFor, alongOf, isLob, length, numbersOf, type Reading } from './read';

type Ctx = CanvasRenderingContext2D;
type Spot = [x: number, y: number];

/** A view from the player's eye, and where the paint got to in it, in its own pixels. */
export interface Photo {
  pic: CanvasImageSource;
  hit: Spot | null;
}
export interface LaneBunker {
  outline: Spot[];
  color: string;
  /** How tall it is at a field spot, 0 beside it. */
  heightAt: (x: number, y: number) => number;
}
export interface LanePicture {
  title: string;
  /** The layout's name. */
  field: string;
  /** Sizes: VIEW and CLOSE. `times`: how many times closer the close one is. */
  view: Photo;
  close?: Photo & { times: number };
  bunkers: LaneBunker[];
  ours: Spot[];
  opps: Spot[];
  shot: Reading;
}

const DARK = '#10251a', SOFT = '#b9d6c2', EDGE = '#4b6b57', TURF = '#2c5e3a', AIR = '#dfeee6', PAINT = '#ffd83a', OURS = '#ffd21f', OPPS = '#ff4fa3', DROP = '#8f1d16';
export const VIEW: Rect = { x: 40, y: 92, w: 1080, h: 608 };
const CLOSE: Rect = { x: VIEW.x + 18, y: VIEW.y + 18, w: 300, h: 300 };
export const CLOSE_SIZE = CLOSE.w;
const TOP: Rect = { x: 1144, y: VIEW.y, w: 736, h: VIEW.h };
const SIDE: Rect = { x: 40, y: 720, w: 1840, h: 196 };

function words(c: Ctx, t: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left') {
  c.font = `${weight} ${size}px ${uiFont()}`;
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(t, x, y);
}
function box(c: Ctx, r: Rect, draw: () => void, edge = EDGE) {
  c.save();
  c.beginPath();
  c.rect(r.x, r.y, r.w, r.h);
  c.clip();
  draw();
  c.restore();
  c.lineWidth = 4;
  c.strokeStyle = edge;
  c.strokeRect(r.x, r.y, r.w, r.h);
}
/** A small name in a box's corner. `right`: its right edge is at x. */
function tag(c: Ctx, t: string, x: number, y: number, right = false) {
  c.font = `600 24px ${uiFont()}`;
  const w = c.measureText(t).width + 28;
  const left = right ? x - w : x;
  c.fillStyle = DARK;
  c.fillRect(left, y, w, 40);
  words(c, t, left + 14, y + 29, 24, 600, '#fff');
}
function dot(c: Ctx, [x, y]: Spot, r: number, color: string) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = DARK;
  c.stroke();
}
/** A line with a dark edge, so it shows on anything. */
function line(c: Ctx, pts: Spot[]) {
  for (const [w, color] of [[9, DARK], [5, PAINT]] as const) {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    c.stroke();
  }
}
function crosshair(c: Ctx, x: number, y: number) {
  for (const [w, color] of [[5, DARK], [2.2, '#fff']] as const) {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.beginPath();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      c.moveTo(x + a * 9, y + b * 9);
      c.lineTo(x + a * 24, y + b * 24);
    }
    c.moveTo(x + 2, y);
    c.arc(x, y, 2, 0, Math.PI * 2);
    c.stroke();
  }
}
const photo = (c: Ctx, p: Photo, r: Rect, size: number) => {
  c.drawImage(p.pic, r.x, r.y, r.w, r.h);
  crosshair(c, r.x + r.w / 2, r.y + r.h / 2);
  if (p.hit) dot(c, [r.x + p.hit[0], r.y + p.hit[1]], size, PAINT);
};

function fromAbove(c: Ctx, p: LanePicture) {
  const k = Math.min(TOP.w / FIELD_LENGTH, TOP.h / FIELD_WIDTH);
  const ox = TOP.x + (TOP.w - FIELD_LENGTH * k) / 2, oy = TOP.y + (TOP.h - FIELD_WIDTH * k) / 2;
  const at = (x: number, y: number): Spot => [ox + x * k, oy + y * k];
  box(c, TOP, () => {
    c.fillStyle = TURF;
    c.fillRect(TOP.x, TOP.y, TOP.w, TOP.h);
    c.strokeStyle = 'rgba(255,255,255,.13)';
    c.lineWidth = 1.5;
    c.beginPath();
    for (let i = 0; i <= FIELD_LENGTH; i += 10) (c.moveTo(...at(i, 0)), c.lineTo(...at(i, FIELD_WIDTH)));
    for (let i = 0; i <= FIELD_WIDTH; i += 10) (c.moveTo(...at(0, i)), c.lineTo(...at(FIELD_LENGTH, i)));
    c.stroke();
    for (const b of p.bunkers) {
      c.beginPath();
      b.outline.forEach((q, i) => (i ? c.lineTo(...at(...q)) : c.moveTo(...at(...q))));
      c.closePath();
      c.fillStyle = b.color;
      c.fill();
      c.strokeStyle = '#fff';
      c.lineWidth = 2;
      c.stroke();
    }
    for (const q of p.ours) dot(c, at(...q), 9, OURS);
    for (const q of p.opps) dot(c, at(...q), 9, OPPS);
    const { eye, at: end, path } = p.shot;
    dot(c, at(eye[0], eye[1]), 13, OURS);
    line(c, [at(path[0][0], path[0][1]), at(end[0], end[1])]);
    dot(c, at(end[0], end[1]), 8, PAINT);
  });
  tag(c, 'From above', TOP.x + 2, TOP.y + 2);
}

/** The flight from the side, feet the same size both ways. */
function fromSide(c: Ctx, p: LanePicture) {
  const s = p.shot, r = SIDE, along = alongOf(s);
  const [x0, y0, barrel] = s.path[0];
  const top = Math.max(7.2, s.line + 0.6, ...s.path.map((q) => q[2] + 0.6)), far = s.dist + 11;
  const k = Math.min((r.w - 60) / (far + 4), (r.h - 16) / top);
  const left = r.x + 30 + 3 * k + (r.w - 60 - (far + 4) * k) / 2, ground = r.y + r.h - 14;
  const at = (d: number, z: number): Spot => [left + d * k, ground - z * k];
  const body = (d: number, tall: number, color: string) => {
    const [x] = at(d, 0);
    c.fillStyle = color;
    c.strokeStyle = DARK;
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(x - 0.75 * k, ground - (tall - 0.95) * k, 1.5 * k, (tall - 0.95) * k, 0.35 * k);
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(x, ground - (tall - 0.48) * k, 0.45 * k, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  };
  box(c, r, () => {
    c.fillStyle = AIR;
    c.fillRect(r.x, r.y, r.w, r.h);
    c.fillStyle = TURF;
    c.fillRect(r.x, ground, r.w, 20);
    c.strokeStyle = 'rgba(16,37,26,.16)';
    c.lineWidth = 1.5;
    c.beginPath();
    for (let d = 0; d <= far; d += 10) (c.moveTo(...at(d, 0)), c.lineTo(...at(d, top)));
    for (let z = 10; z <= top; z += 10) (c.moveTo(r.x, at(0, z)[1]), c.lineTo(r.x + r.w, at(0, z)[1]));
    c.stroke();
    // Every bunker right under the path, as tall as it is there, and the closest the paint came over one.
    let run: { pts: Spot[]; color: string } | null = null, gap: { in: number; d: number; z: number } | null = null, i = 0;
    const runs: Array<{ pts: Spot[]; color: string }> = [];
    for (let d = -3; d <= far; d += 0.25) {
      let tall = 0, color = '';
      for (const b of p.bunkers) {
        const z = b.heightAt(x0 + s.ux * d, y0 + s.uy * d);
        if (z > tall) (tall = z), (color = b.color);
      }
      if (tall <= 0.05) {
        run = null;
        continue;
      }
      if (!run) runs.push((run = { pts: [], color }));
      run.pts.push([d, tall]);
      while (i < s.path.length - 1 && along(s.path[i][0], s.path[i][1]) < d) i++;
      const over = (s.path[i][2] - tall) * 12;
      if (d > 1 && d < s.dist - 1 && over > 0 && (!gap || over < gap.in)) gap = { in: over, d, z: s.path[i][2] };
    }
    for (const q of runs) {
      c.beginPath();
      c.moveTo(...at(q.pts[0][0], 0));
      for (const [d, z] of q.pts) c.lineTo(...at(d, z));
      c.lineTo(...at(q.pts[q.pts.length - 1][0], 0));
      c.closePath();
      c.fillStyle = q.color;
      c.fill();
      c.strokeStyle = DARK;
      c.lineWidth = 2;
      c.stroke();
    }
    body(-0.2, Math.min(6, s.eye[2] + 0.5), OURS);
    if (s.reached && s.who) body(s.dist + (s.word === 'Hit' ? 0.95 : 0), s.who.top, OPPS);
    c.setLineDash([12, 10]);
    c.lineWidth = 3;
    c.strokeStyle = DARK;
    c.beginPath();
    c.moveTo(...at(0, barrel));
    c.lineTo(...at(s.dist, s.line));
    c.stroke();
    c.setLineDash([]);
    line(c, [...s.path.map((q): Spot => [along(q[0], q[1]), q[2]]).filter(([d]) => d < s.dist), [s.dist, s.at[2]] as Spot].map((q) => at(...q)));
    dot(c, at(s.dist, s.at[2]), 7, PAINT);
    const [, a] = at(0, s.line), [end, b] = at(s.dist, s.at[2]), x = end + (s.reached ? 2.6 * k : 16);
    c.beginPath();
    for (const [u, v, w, z] of [[x - 8, a, x + 8, a], [x, a, x, b], [x - 8, b, x + 8, b]]) (c.moveTo(u, v), c.lineTo(w, z));
    for (const [w, color] of [[10, AIR], [4, DROP]] as const) {
      c.lineWidth = w;
      c.strokeStyle = color;
      c.stroke();
    }
    const drop = 'Drop ' + numbersOf(s)[1][0], y = (a + b) / 2 + 8;
    // A light edge, so it reads over a bunker too.
    c.font = `700 24px ${uiFont()}`;
    c.textAlign = 'left';
    c.lineWidth = 9;
    c.strokeStyle = AIR;
    c.strokeText(drop, x + 16, y);
    words(c, drop, x + 16, y, 24, 700, DROP);
    if (gap && gap.in < 36) {
      const [gx, gy] = at(gap.d, Math.max(gap.z, barrel + Math.tan(s.up) * gap.d));
      words(c, `Clears by ${Math.round(gap.in)} in`, Math.max(r.x + 120, Math.min(r.x + r.w - 120, gx)), Math.max(r.y + 30, gy - 12), 22, 700, DARK, 'center');
    }
  });
  tag(c, 'From the side, to scale', r.x + 2, r.y + 2);
}

export function laneSlide(p: LanePicture): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SLIDE_W;
  canvas.height = SLIDE_H;
  const c = canvas.getContext('2d')!;
  c.lineJoin = c.lineCap = 'round';
  c.fillStyle = DARK;
  c.fillRect(0, 0, SLIDE_W, SLIDE_H);
  const s = p.shot, n = numbersOf(s), right = SLIDE_W - 40;
  words(c, `${p.title}, ${n[0][0]}`, 40, 64, 44, 800, '#fff');
  words(c, p.field, right, 62, 30, 500, SOFT, 'right');
  box(c, VIEW, () => photo(c, p.view, VIEW, 6));
  if (p.close) {
    const z = p.close;
    box(c, CLOSE, () => photo(c, z, CLOSE, 8), PAINT);
    tag(c, `Closer, ${Math.round(z.times)}x`, CLOSE.x + 3, CLOSE.y + CLOSE.h - 43);
  }
  tag(c, 'What you see', VIEW.x + VIEW.w - 2, VIEW.y + 2, true);
  fromAbove(c, p);
  fromSide(c, p);
  let x = 40;
  for (const [value, name] of [n[0], n[1], [n[2][0], 'Flight time'], [`${Math.round(s.path[0][3])} to ${n[3][0]}`, s.word === 'Hit' ? 'Barrel to hit' : 'Barrel to there']]) {
    words(c, value, x, 990, 50, 800, PAINT);
    const w = Math.max(c.measureText(value).width, 150);
    words(c, name, x, 1030, 24, 500, SOFT);
    x += w + 52;
  }
  const aim = aimFor(s), lob = isLob(s), under = length(Math.round(s.under));
  const big = lob ? `${Math.round((s.up * 180) / Math.PI)}° up` : aim || `${under} over your target`;
  words(c, lob ? 'A lob, with the barrel' : aim ? 'To hit the chest, aim at' : 'Aim this much higher', right, 962, 26, 500, SOFT, 'right');
  let size = 46;
  for (; size > 24; size -= 2) {
    c.font = `800 ${size}px ${uiFont()}`;
    if (c.measureText(big).width < right - x) break;
  }
  words(c, big, right, 1010, size, 800, '#fff', 'right');
  words(c, lob ? 'Too high for the crosshair to show' : aim ? `That is ${under} above where the paint lands` : 'Paint lands that far under the crosshair', right, 1046, 24, 500, SOFT, 'right');
  return canvas;
}
