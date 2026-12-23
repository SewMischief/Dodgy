// Shared by the 2D and 3D field walks: the lane options (simple line or 3D cone) and the break/bounce heat map.
import { BOUNCE_CHOICES, BOUNCE_FPS, STD_PAINT, arriveFps, bounceDistance, maxLane, paintFps } from '../physics/lanes.ts';
import { GUN_HEIGHT } from './marks.ts';
import type { FieldSite, Mark, Settings } from './types.ts';
import { matchWind, type MatchWind } from '../weather/windLane.ts';
import { FIELD_LENGTH, FIELD_WIDTH } from './types.ts';

export interface LaneLook {
  /** Lanes as red/white/red cones with the 0 to 2 mph breeze spread, instead of one simple line. */
  cones: boolean;
  /** The break/bounce heat map around every shown lane's shooter. */
  heat: boolean;
  /** Paint might bounce under this speed: 100, or 130 / 160 for bouncier paint (Goldy). */
  bounce: number;
  /** The field's match wind, while a match's weather is on: lanes also show where the paint really goes. */
  wind: MatchWind | null;
  /** Which of PAINTS the lanes and opps' beams are shot with (Shot card): 0 best (green line) to 4 worst (red line). */
  paint: number;
  /** Where a lane's paint leaves from, ft, unless the lane has its own heights (Shot card's shooter height). */
  gun: number;
}

/** Shooter height (the whole player, ft) when the Shot card hasn't set one: the player height in Profile. */
export const shooterHeight = (s: Settings) => s.shot?.height ?? s.personHeight;
/**
 * Where a lane's paint leaves from: two thirds of the shooter's height, shooting from cover (4 ft for a 6 ft
 * shooter, what lanes always used).
 */
export const gunFor = (height: number) => Math.round(((height * GUN_HEIGHT) / 6) * 100) / 100;
export const lanePaint = (s: Settings) => s.shot?.paint ?? STD_PAINT;

/** `windBent` false: lanes never bend with the wind (Field Day: Goldy, Dec 18, "Leave out wind-bent lanes"). */
export const laneLook = (s: Settings, site?: FieldSite, windBent = true): LaneLook => ({
  cones: !!s.lanes?.cones,
  heat: !!s.lanes?.heat,
  bounce: s.lanes?.bounce ?? BOUNCE_FPS,
  wind: windBent ? matchWind(site) : null,
  paint: lanePaint(s),
  gun: gunFor(shooterHeight(s)),
});
/** Blue, like the wind arrow in the Weather card. */
export const WIND_COLOR = '#1d6fd8';
/** The next choice for "paint bounces under", for the tile that steps through them. */
export const nextBounce = (fps: number) => BOUNCE_CHOICES[(BOUNCE_CHOICES.indexOf(fps as (typeof BOUNCE_CHOICES)[number]) + 1) % BOUNCE_CHOICES.length];

/** Spread edges (red) and the calm-air line (white). */
export const CONE_EDGE = '#ff3b30';
export const CONE_MID = '#ffffff';
/** The shot simulator's yellow: balls that hit the target, on the field and on its card. */
export const SIM_HIT = '#ffe21a';
/** The gentle "might bounce" note: a soft warm white, not an alarm. */
export const SLOW_NOTE = '#ffe2b8';

export const slowText = (fps: number) => `${Math.round(fps)} fps · might bounce`;

/** Pixels per foot in the heat map. */
const PX = 2;
let heatKey = '';
let heatCanvas: HTMLCanvasElement | null = null;

/** Where shown lanes are shot from (one spot each, repeats dropped). */
export function shooters(marks: Mark[]): Array<[number, number]> {
  const seen = new Set<string>();
  const out: Array<[number, number]> = [];
  for (const m of marks) {
    if (m.layer !== 'lane' || m.points.length < 4) continue;
    const k = `${m.points[0].toFixed(1)},${m.points[1].toFixed(1)}`;
    if (!seen.has(k)) seen.add(k), out.push([m.points[0], m.points[1]]);
  }
  return out;
}

// Diverging around 100 fps: teal where paint breaks, orange-red where it might bounce, a white line at 100 fps.
const FAST = [15, 110, 95];
const EDGE = [150, 214, 200];
const BOUNCE = [224, 89, 42];

/** Color for an arrival speed, [r, g, b, alpha 0-255]: pale teal near 100 fps to deep teal at full speed. */
export function heatColor(fps: number, bounce = BOUNCE_FPS, paint = STD_PAINT): [number, number, number, number] {
  if (fps >= bounce) {
    const q = Math.min(1, (fps - bounce) / (paintFps(paint) - 50 - bounce));
    const c = EDGE.map((e, i) => Math.round(e + (FAST[i] - e) * q));
    return [c[0], c[1], c[2], Math.round(70 + 80 * q)];
  }
  const q = Math.min(1, (bounce - fps) / 40);
  return [BOUNCE[0], BOUNCE[1], BOUNCE[2], Math.round(70 + 100 * q)];
}

/**
 * The heat map over the whole field (2 px per ft, field x across, field y down): each spot gets the speed paint
 * arrives at from the nearest shooter. Drawn once per set of shooters and kept, so moving around costs nothing.
 */
export function heatMap(spots: Array<[number, number]>, bounce = BOUNCE_FPS, paint = STD_PAINT): HTMLCanvasElement | null {
  if (!spots.length || typeof document === 'undefined') return null;
  const key = bounce + '|' + paint + '|' + spots.map((s) => s.join(',')).join(';');
  const MAX_LANE = maxLane(paint);
  if (key === heatKey && heatCanvas) return heatCanvas;
  const w = FIELD_LENGTH * PX, h = FIELD_WIDTH * PX;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  // Speed by whole foot, looked up instead of worked out per pixel.
  const lut: number[] = [];
  for (let d = 0; d <= MAX_LANE + 1; d++) lut.push(arriveFps(d, paint));
  const near = new Float32Array(w * h);
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const x = (px + 0.5) / PX, y = (py + 0.5) / PX;
      let best = Infinity;
      for (const [sx, sy] of spots) best = Math.min(best, (x - sx) ** 2 + (y - sy) ** 2);
      near[py * w + px] = Math.sqrt(best);
    }
  for (let i = 0; i < w * h; i++) {
    const d = near[i];
    if (d > MAX_LANE) continue;
    const f = d | 0;
    const fps = lut[f] + (lut[f + 1] - lut[f]) * (d - f);
    const [r, g, b, a] = heatColor(fps, bounce, paint);
    img.data.set([r, g, b, a], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  // Thin rings where paint arrives at 200 and 150 fps, and a stronger one where it might bounce.
  // One ring per shooter, cut where another shooter is closer.
  const rings: Array<[number, number, string]> = [[200, 1, '#ffffff66'], [bounce, 2, '#ffffffee']];
  if (bounce < 150) rings.splice(1, 0, [150, 1, '#ffffff99']);
  for (const [fps, width, color] of rings) ring(spots, bounceDistance(fps, paint), width, color, ctx);
  heatKey = key;
  heatCanvas = c;
  return c;
}

function ring(spots: Array<[number, number]>, ring: number, width: number, color: string, ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (const [sx, sy] of spots) {
    ctx.save();
    ctx.beginPath();
    for (let a = 0; a <= 360; a += 2) {
      const x = sx + ring * Math.cos((a * Math.PI) / 180), y = sy + ring * Math.sin((a * Math.PI) / 180);
      const mine = spots.every(([ox, oy]) => (x - ox) ** 2 + (y - oy) ** 2 >= ring * ring - 0.5);
      if (mine) ctx.lineTo(x * PX, y * PX);
      else ctx.moveTo(x * PX, y * PX);
    }
    ctx.stroke();
    ctx.restore();
  }
}
