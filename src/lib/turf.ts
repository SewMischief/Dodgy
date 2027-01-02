import * as THREE from 'three';
import { uiFont } from './font';
import type { Look } from './look';
import { FIELD_PAD } from './outerGround';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';

// The grass under a 3D field. Walk (scene3d.ts) and Play (game.js) lay the same pictures, each painted once.

const PX = 16; // dots per foot

function canvas(w: number, h: number, paint: (ctx: CanvasRenderingContext2D, W: number, H: number) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  // Nothing shows through grass. Saying so lets it go to the graphics chip as it is.
  paint(c.getContext('2d', { alpha: false })!, w, h);
  return c;
}

/**
 * Makes each dot a little lighter or darker, by luck, up to `size` from darkest to lightest. Green takes all of it, and `red` and
 * `blue` say how much those two take. Only the top row is read, so what's there so far has to run straight down, like the stripes.
 */
function grain(ctx: CanvasRenderingContext2D, W: number, H: number, size: number, red: number, blue: number) {
  const top = ctx.getImageData(0, 0, W, 1).data;
  // Every color up there, in 256 shades. Picking one of those for a dot is a lot quicker than working it out.
  const shades = new Map<number, Uint32Array>();
  const across = Array.from({ length: W }, (_, x) => {
    const [r, g, b] = top.subarray(x * 4);
    const color = (r << 16) | (g << 8) | b;
    let s = shades.get(color);
    if (!s) {
      const dots = new Uint8ClampedArray(256 * 4);
      for (let i = 0; i < 256; i++) {
        const n = (i / 255 - 0.5) * size;
        dots.set([r + n * red, g + n, b + n * blue, 255], i * 4);
      }
      shades.set(color, (s = new Uint32Array(dots.buffer)));
    }
    return s;
  });
  const img = ctx.createImageData(W, H);
  const dots = new Uint32Array(img.data.buffer);
  // A quick random number (xorshift), because Math.random takes most of the time over this many dots.
  let luck = (Math.random() * 0xffffffff) | 1;
  for (let i = 0, x = 0; i < dots.length; i++) {
    luck ^= luck << 13;
    luck ^= luck >>> 17;
    luck ^= luck << 5;
    dots[i] = across[x][luck >>> 24];
    if (++x === W) x = 0;
  }
  ctx.putImageData(img, 0, 0);
}

/** Makes flat turf read as grass: soft lighter and darker patches a few feet across, then thousands of tiny blades in a few shades. */
function blades(ctx: CanvasRenderingContext2D, W: number, H: number, pxPerFt: number) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const patches = Math.round((W * H) / (pxPerFt * pxPerFt * 40));
  for (let i = 0; i < patches; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = (2 + rnd() * 5) * pxPerFt;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rnd() < 0.5 ? 'rgba(220,235,170,0.07)' : 'rgba(10,40,10,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Short strokes leaning a little, batched by shade so it stays quick.
  const shades = ['rgba(255,255,220,0.10)', 'rgba(0,30,0,0.12)', 'rgba(180,220,120,0.08)'];
  const strokes = Math.round((W * H) / 70) / shades.length;
  const len = Math.max(2, pxPerFt * 0.35);
  ctx.lineWidth = Math.max(1, pxPerFt * 0.06);
  ctx.lineCap = 'round';
  for (const shade of shades) {
    ctx.strokeStyle = shade;
    ctx.beginPath();
    for (let i = 0; i < strokes; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const a = -Math.PI / 2 + (rnd() - 0.5) * 1.2;
      const l = len * (0.5 + rnd());
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
    ctx.stroke();
  }
}

/** The field: mown turf with the 10 ft grid and the numbers painted on it. */
export function fieldTurf(look: Look): HTMLCanvasElement {
  // The grass is painted for a quarter of the field, and turned over for the rest.
  const quarter = canvas((FIELD_LENGTH / 2 + FIELD_PAD) * PX, (FIELD_WIDTH / 2 + FIELD_PAD) * PX, (ctx, W, H) => {
    ctx.fillStyle = look.turf;
    ctx.fillRect(0, 0, W, H);
    // Mowing stripes every 10 ft.
    ctx.fillStyle = `rgba(255,255,255,${look.stripe})`;
    for (let x = 0; x < FIELD_LENGTH / 2; x += 20) ctx.fillRect((x + FIELD_PAD) * PX, 0, 10 * PX, H);
    grain(ctx, W, H, look.grain, 0.5, 0.35);
    blades(ctx, W, H, PX);
  });
  return canvas((FIELD_LENGTH + FIELD_PAD * 2) * PX, (FIELD_WIDTH + FIELD_PAD * 2) * PX, (ctx, W, H) => {
    ctx.imageSmoothingEnabled = false; // dot for dot, so it would only take longer
    for (const a of [1, -1]) for (const b of [1, -1]) {
      ctx.setTransform(a, 0, 0, b, a < 0 ? W : 0, b < 0 ? H : 0);
      ctx.drawImage(quarter, 0, 0);
    }
    ctx.resetTransform();
    const at = (ft: number) => (ft + FIELD_PAD) * PX;
    // Grid: thin, soft painted lines that sit in the grass. Boundary and both center lines a little stronger.
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = look.lineColor;
    ctx.lineWidth = 0.12 * PX;
    ctx.beginPath();
    for (let x = 10; x < FIELD_LENGTH; x += 10) {
      ctx.moveTo(at(x), at(0));
      ctx.lineTo(at(x), at(FIELD_WIDTH));
    }
    for (let y = 10; y < FIELD_WIDTH; y += 10) {
      ctx.moveTo(at(0), at(y));
      ctx.lineTo(at(FIELD_LENGTH), at(y));
    }
    ctx.stroke();
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = '#f2f2ec';
    ctx.lineWidth = 0.26 * PX;
    ctx.strokeRect(at(0), at(0), FIELD_LENGTH * PX, FIELD_WIDTH * PX);
    // Both center lines dotted, as thick as each other (Goldy, Dec 20).
    ctx.setLineDash([0.01, 1.1 * PX]);
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.4 * PX;
    ctx.beginPath();
    ctx.moveTo(at(FIELD_LENGTH / 2), at(0));
    ctx.lineTo(at(FIELD_LENGTH / 2), at(FIELD_WIDTH));
    ctx.moveTo(at(0), at(FIELD_WIDTH / 2));
    ctx.lineTo(at(FIELD_LENGTH), at(FIELD_WIDTH / 2));
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Numbers along both sidelines, readable from that sideline.
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = (feet: number, x: number, y: number, flip: boolean, size: number) => {
      ctx.save();
      ctx.translate(at(x), at(y));
      if (flip) ctx.rotate(Math.PI);
      ctx.font = look.numberFont.replace('{s}', String(size * PX)).replace('{f}', uiFont());
      ctx.fillText(String(feet), 0, 0);
      ctx.restore();
    };
    for (let x = 10; x < FIELD_LENGTH; x += 10) {
      label(x, x, FIELD_WIDTH - 5, false, 3.2);
      label(FIELD_LENGTH - x, x, 5, true, 3.2);
    }
    label(75, FIELD_LENGTH / 2, FIELD_WIDTH - 5, false, 4.2);
    label(75, FIELD_LENGTH / 2, 5, true, 4.2);
  });
}

/** Plainer grass, which repeats all around the field. */
export const plainGrass = (look: Look): HTMLCanvasElement =>
  canvas(512, 512, (ctx, W, H) => {
    ctx.fillStyle = look.turf;
    ctx.fillRect(0, 0, W, H);
    grain(ctx, W, H, look.grain, 0.6, 0.4);
    blades(ctx, W, H, 6);
  });

/** A picture for the ground. It goes to the graphics chip the way it was painted, because turning it over on the way takes longer than sending it, so it's read bottom to top. */
export function groundPicture(c?: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c!);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  t.repeat.y = -1;
  t.offset.y = 1;
  return t;
}
