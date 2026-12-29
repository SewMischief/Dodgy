import type { LogoPic } from './logos.ts';

/** What goes behind an added logo. */
export type Behind = 'nothing' | 'white' | 'black';
/** A picture's dots: red, green, blue, and see-through, four numbers each. */
export interface Dots {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** This light or lighter counts as a plain background. */
const LIGHT = 205;
/** Longest side of a saved logo, and about how big its file may be. */
const LONG = 512;
const BYTES = 60_000;

const light = (d: Uint8ClampedArray, i: number) => Math.min(d[i], d[i + 1], d[i + 2]) > LIGHT && d[i + 3] > 250;

const edgeDots = (w: number, h: number) => {
  const out: number[] = [];
  for (let x = 0; x < w; x++) out.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) out.push(y * w, y * w + w - 1);
  return out;
};

/** Is it a logo on a plain light background, one that can be cleared? */
export function plainBehind({ data, width, height }: Dots): boolean {
  const e = edgeDots(width, height);
  return e.filter((k) => light(data, k * 4)).length > e.length * 0.94;
}

/** Already cut out: see-through somewhere along its edges. */
export function cutOut({ data, width, height }: Dots): boolean {
  const e = edgeDots(width, height);
  return e.filter((k) => data[k * 4 + 3] < 128).length > e.length * 0.25;
}

/** Clears a plain light background, from the edges in. White inside the logo stays. */
export function clearBehind({ data, width: w, height: h }: Dots): void {
  const gone = new Uint8Array(w * h);
  const next: number[] = [];
  const look = (k: number) => {
    if (!gone[k] && light(data, k * 4)) {
      gone[k] = 1;
      next.push(k);
    }
  };
  edgeDots(w, h).forEach(look);
  while (next.length) {
    const k = next.pop()!;
    const x = k % w;
    if (x > 0) look(k - 1);
    if (x < w - 1) look(k + 1);
    if (k >= w) look(k - w);
    if (k < w * (h - 1)) look(k + w);
  }
  // Half see-through right at the cut, so the edge isn't jagged.
  for (let k = 0; k < w * h; k++) {
    const x = k % w;
    let near = 0;
    let of = 0;
    for (let r = -w; r <= w; r += w)
      for (let c = -1; c <= 1; c++) {
        const q = k + r + c;
        if (q < 0 || q >= w * h || x + c < 0 || x + c >= w) continue;
        of++;
        near += gone[q];
      }
    if (near) data[k * 4 + 3] = gone[k] ? 0 : Math.round(data[k * 4 + 3] * (1 - near / of));
  }
}

/** The part that shows: left, top, width, and height. */
export function shownPart({ data, width: w, height: h }: Dots): [number, number, number, number] {
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (let k = 0; k < w * h; k++) {
    if (data[k * 4 + 3] < 20) continue;
    const x = k % w;
    const y = (k / w) | 0;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return x1 < 0 ? [0, 0, w, h] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const;
};

/** Opens a picture file, at a size that's quick to work on. */
export async function openPicture(file: Blob): Promise<{ picture: HTMLCanvasElement; plain: boolean }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error('Could not open that picture'));
      i.src = url;
    });
    // A drawing (SVG) can come without a size.
    const [w, h] = [img.naturalWidth || LONG, img.naturalHeight || LONG];
    const k = Math.min(1, (LONG * 2) / Math.max(w, h));
    const [c, x] = canvas(w * k, h * k);
    x.drawImage(img, 0, 0, c.width, c.height);
    return { picture: c, plain: plainBehind(x.getImageData(0, 0, c.width, c.height)) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The finished logo: background cleared or not, trimmed, with what goes behind it, and small. */
export function finishLogo(picture: HTMLCanvasElement, { clear, behind }: { clear: boolean; behind: Behind }): Pick<LogoPic, 'url' | 'w' | 'h'> {
  const [c, x] = canvas(picture.width, picture.height);
  x.drawImage(picture, 0, 0);
  const dots = x.getImageData(0, 0, c.width, c.height);
  const free = clear || cutOut(dots);
  if (clear) {
    clearBehind(dots);
    x.putImageData(dots, 0, 0);
  }
  const [l, t, w, h] = shownPart(dots);
  const pad = behind === 'nothing' ? 0 : Math.max(w, h) * 0.08;
  let out: Pick<LogoPic, 'url' | 'w' | 'h'>;
  // Safari can't save WebP from here, so its files are bigger: a little smaller each time until it fits.
  for (let long = LONG; ; long *= 0.8) {
    const k = Math.min(1, long / (Math.max(w, h) + pad * 2));
    const [o, y] = canvas((w + pad * 2) * k, (h + pad * 2) * k);
    y.imageSmoothingQuality = 'high';
    if (!free || behind !== 'nothing') {
      // A picture without a cut-out shape gets round corners, like a sticker.
      y.beginPath();
      y.roundRect(0, 0, o.width, o.height, Math.max(o.width, o.height) * 0.08);
      y.clip();
    }
    if (behind !== 'nothing') {
      y.fillStyle = behind === 'white' ? '#fff' : '#111';
      y.fillRect(0, 0, o.width, o.height);
    }
    y.drawImage(c, l, t, w, h, pad * k, pad * k, w * k, h * k);
    out = { url: o.toDataURL('image/webp', 0.82), w: o.width, h: o.height };
    if ((out.url.length * 3) / 4 < BYTES || long < 260) return out;
  }
}
