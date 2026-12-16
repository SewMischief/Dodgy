import { BODY, EDGE, HEAD, SLIDE_H, SLIDE_W, containRect, coverCrop, miniRect } from './layout';

export interface SlideKey {
  color: string;
  label: string;
}

export interface SlideInfo {
  title: string;
  sub: string;
  /** The layers showing (Lanes, Breakouts...), drawn as a small key bottom left. */
  keys: SlideKey[];
  /** 'fill' for the 3D view (cut to fit), 'whole' for the 2D layout (every bunker kept). */
  fit: 'fill' | 'whole';
}

const FONT = 'system-ui, -apple-system, sans-serif';
const DARK = '#10251a';

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });

/** One 16:9 slide: a title bar, the field picture, the minimap bottom right, and a layers key bottom left. */
export async function drawSlide(picture: string, mini: HTMLCanvasElement | null, info: SlideInfo): Promise<Blob> {
  const img = await loadImage(picture);
  if (!img) throw new Error('No picture');
  const c = document.createElement('canvas');
  c.width = SLIDE_W;
  c.height = SLIDE_H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  if (info.fit === 'fill') {
    const s = coverCrop(img.width, img.height, BODY.w, BODY.h);
    ctx.drawImage(img, s.x, s.y, s.w, s.h, BODY.x, BODY.y, BODY.w, BODY.h);
  } else {
    const r = containRect(img.width, img.height, { x: EDGE, y: HEAD + EDGE / 2, w: SLIDE_W - EDGE * 2, h: SLIDE_H - HEAD - EDGE });
    ctx.drawImage(img, r.x, r.y, r.w, r.h);
  }

  // Title bar.
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 50px ${FONT}`;
  ctx.fillText(info.title, 44, info.sub ? HEAD * 0.4 : HEAD * 0.5, SLIDE_W - 300);
  if (info.sub) {
    ctx.fillStyle = '#b9d6c2';
    ctx.font = `600 26px ${FONT}`;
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

  // Minimap inset on a white card.
  if (mini && mini.width > 0 && mini.height > 0) {
    const m = miniRect(mini.width, mini.height);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(m.x - 10, m.y - 10, m.w + 20, m.h + 20, 16);
    ctx.fill();
    ctx.drawImage(mini, m.x, m.y, m.w, m.h);
  }

  // Layers key.
  if (info.keys.length) {
    ctx.font = `700 28px ${FONT}`;
    const widths = info.keys.map((k) => ctx.measureText(k.label).width);
    const w = widths.reduce((a, b) => a + b + 76, 12);
    const y = SLIDE_H - EDGE - 32;
    ctx.fillStyle = 'rgba(16, 37, 26, 0.9)';
    ctx.beginPath();
    ctx.roundRect(EDGE, y - 32, w, 64, 14);
    ctx.fill();
    let x = EDGE + 22;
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

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No slide'))), 'image/jpeg', 0.9));
}
