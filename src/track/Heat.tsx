import { useMemo } from 'react';
import { Circle, Image as KImage } from 'react-konva';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import type { HeatPt } from './stats';

// A soft heat map: each logged spot adds a blob, colored from cool blue to hot red.

const RES = 3; // pixels per foot
// One warm hue family, light to dark: more spots = deeper red.
const STOPS: Array<[number, [number, number, number, number]]> = [
  [0, [255, 236, 140, 0]],
  [0.25, [255, 214, 90, 110]],
  [0.55, [255, 150, 40, 170]],
  [0.8, [235, 80, 30, 205]],
  [1, [190, 20, 20, 230]],
];

function color(v: number): [number, number, number, number] {
  for (let i = 1; i < STOPS.length; i++) {
    if (v <= STOPS[i][0]) {
      const [a, ca] = STOPS[i - 1];
      const [b, cb] = STOPS[i];
      const t = (v - a) / (b - a);
      return [0, 1, 2, 3].map((k) => ca[k] + (cb[k] - ca[k]) * t) as [number, number, number, number];
    }
  }
  return STOPS[STOPS.length - 1][1];
}

export function heatCanvas(pts: HeatPt[], sigma = 3.5): HTMLCanvasElement {
  const W = FIELD_LENGTH * RES;
  const H = FIELD_WIDTH * RES;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  if (!pts.length) return c;
  const grid = new Float32Array(W * H);
  const s = sigma * RES;
  const rad = Math.ceil(s * 3);
  const kern: number[] = [];
  for (let d = -rad; d <= rad; d++) kern.push(Math.exp(-(d * d) / (2 * s * s)));
  for (const p of pts) {
    const px = Math.round(p.x * RES);
    const py = Math.round(p.y * RES);
    const w = p.w ?? 1;
    for (let dy = -rad; dy <= rad; dy++) {
      const y = py + dy;
      if (y < 0 || y >= H) continue;
      const ky = kern[dy + rad] * w;
      for (let dx = -rad; dx <= rad; dx++) {
        const x = px + dx;
        if (x < 0 || x >= W) continue;
        grid[y * W + x] += ky * kern[dx + rad];
      }
    }
  }
  let max = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] > max) max = grid[i];
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  for (let i = 0; i < grid.length; i++) {
    const v = grid[i] / max;
    if (v < 0.01) continue;
    const [r, g, b, a] = color(Math.sqrt(v));
    img.data[i * 4] = r;
    img.data[i * 4 + 1] = g;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = a;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function HeatLayer({ pts }: { pts: HeatPt[] }) {
  const canvas = useMemo(() => heatCanvas(pts), [pts]);
  return <KImage image={canvas} x={0} y={0} width={FIELD_LENGTH} height={FIELD_WIDTH} />;
}

export function HeatDots({ pts }: { pts: HeatPt[] }) {
  return (
    <>
      {pts.map((p, i) => (
        <Circle key={i} x={p.x} y={p.y} radius={0.6} fill={p.shooting ? '#ffffff' : '#000000aa'} stroke={p.shooting ? '#000' : undefined} strokeWidth={0.15} />
      ))}
    </>
  );
}
