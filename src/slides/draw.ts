import { uiFont } from '../lib/font';
import qrcode from 'qrcode-generator';
import { BODY, EDGE, HEAD, SIDE, SLIDE_H, SLIDE_W, WHOLE, containRect, coverCrop, miniRect, wrapWords } from './layout';

export interface SlideKey {
  color: string;
  label: string;
}

export interface SlideInfo {
  title: string;
  sub: string;
  /** The layers showing (Lanes, Breakouts...), drawn as a small key: bottom left, or beside a whole field. */
  keys: SlideKey[];
  /** 'fill' for the 3D view (cut to fit), 'whole' for the 2D layout (every bunker kept). */
  fit: 'fill' | 'whole';
  /** Slide-A: a card bottom right, beside a whole field, with a QR code that opens the app on the spot the slide was taken from. */
  spot?: { link: string; words: string; app: string };
}

const DARK = '#10251a';

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });

/** One 16:9 slide: a title bar, the field picture, the minimap, a layers key, and the QR card. */
export async function drawSlide(picture: string, mini: HTMLCanvasElement | null, info: SlideInfo): Promise<Blob> {
  const img = await loadImage(picture);
  if (!img) throw new Error('No picture');
  const c = document.createElement('canvas');
  c.width = SLIDE_W;
  c.height = SLIDE_H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  const whole = info.fit === 'whole';
  if (whole) {
    const r = containRect(img.width, img.height, WHOLE);
    ctx.drawImage(img, r.x, r.y, r.w, r.h);
  } else {
    const s = coverCrop(img.width, img.height, BODY.w, BODY.h);
    ctx.drawImage(img, s.x, s.y, s.w, s.h, BODY.x, BODY.y, BODY.w, BODY.h);
  }

  // Title bar.
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 50px ${uiFont()}`;
  ctx.fillText(info.title, 44, info.sub ? HEAD * 0.4 : HEAD * 0.5, SLIDE_W - 300);
  if (info.sub) {
    ctx.fillStyle = '#b9d6c2';
    ctx.font = `600 26px ${uiFont()}`;
    ctx.fillText(info.sub, 44, HEAD * 0.8, SLIDE_W - 300);
  }
  const logo = await loadImage(import.meta.env.BASE_URL + 'app-icon.svg');
  if (logo) {
    const s = 72;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(SLIDE_W - 44 - s, (HEAD - s) / 2, s, s, 16);
    ctx.clip();
    ctx.drawImage(logo, SLIDE_W - 44 - s, (HEAD - s) / 2, s, s);
    ctx.restore();
  }

  // Minimap inset on a white card (moved up top when the QR card takes the corner).
  if (mini && mini.width > 0 && mini.height > 0) {
    const m = miniRect(mini.width, mini.height);
    if (info.spot) m.y = HEAD + EDGE;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(m.x - 10, m.y - 10, m.w + 20, m.h + 20, 16);
    ctx.fill();
    ctx.drawImage(mini, m.x, m.y, m.w, m.h);
  }

  // Layers key.
  if (info.keys.length) {
    ctx.font = `700 28px ${uiFont()}`;
    const widths = info.keys.map((k) => ctx.measureText(k.label).width);
    const w = widths.reduce((a, b) => a + b + 76, 12);
    const left = whole ? SIDE.x : EDGE;
    const y = whole ? SIDE.y + 32 : SLIDE_H - EDGE - 32;
    ctx.fillStyle = 'rgba(16, 37, 26, 0.9)';
    ctx.beginPath();
    ctx.roundRect(left, y - 32, w, 64, 14);
    ctx.fill();
    let x = left + 22;
    info.keys.forEach((k, i) => {
      ctx.fillStyle = k.color;
      ctx.beginPath();
      ctx.arc(x + 12, y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(k.label, x + 34, y);
      x += widths[i] + 76;
    });
  }

  if (info.spot) drawSpotCard(ctx, info.spot, whole ? SIDE.w : undefined);

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No slide'))), 'image/jpeg', 0.9));
}

/** The QR card: what the view is, how to open it, and the code itself (black on white, with its quiet edge). As wide as its words, or `width` with its words wrapped. */
function drawSpotCard(ctx: CanvasRenderingContext2D, spot: NonNullable<SlideInfo['spot']>, width?: number) {
  const q = qrcode(0, 'M');
  q.addData(spot.link);
  q.make();
  const n = q.getModuleCount();
  const cell = Math.max(4, Math.floor(232 / n));
  const qs = cell * n;
  const pad = 30;
  const room = width ? width - pad * 3 - qs : Infinity;
  /** Each line, and how far under the one above it sits: `gap` for a part's first line, `step` for the ones it wraps to. */
  const rows = [
    { text: spot.words, font: `700 30px ${uiFont()}`, color: '#2e261d', gap: 0, step: 38 },
    { text: `Scan or open in ${spot.app.replace(' ', '\u00a0')} to walk here`, font: `600 26px ${uiFont()}`, color: '#6d6151', gap: 44, step: 34 },
  ].flatMap(({ text: words, font, color, gap, step }) => {
    ctx.font = font;
    return wrapWords(words, room, (t) => ctx.measureText(t).width).map((text, i) => ({ text, font, color, wide: ctx.measureText(text).width, down: i ? step : gap }));
  });
  const w = width ?? pad * 3 + Math.max(...rows.map((r) => r.wide)) + 10 + qs;
  const h = qs + pad * 2;
  const x = SLIDE_W - EDGE - w;
  const y = SLIDE_H - EDGE - h;
  ctx.fillStyle = '#fbf8f1';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fill();
  ctx.textBaseline = 'middle';
  let ty = y + h / 2 - rows.reduce((sum, r) => sum + r.down, 0) / 2;
  for (const r of rows) {
    ty += r.down;
    ctx.font = r.font;
    ctx.fillStyle = r.color;
    ctx.fillText(r.text, x + pad, ty);
  }
  const qx = x + w - pad - qs;
  const qy = y + pad;
  ctx.fillStyle = '#000000';
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) ctx.fillRect(qx + col * cell, qy + r * cell, cell, cell);
}
