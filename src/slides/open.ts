// Opening what a teammate sent (Slide-A): a pack (slides plus the layout file), one slide, or a layout file.
// Layout files are added to Fields (once: a layout already here is used, not copied again). Each slide's QR code
// says which layout and where the camera stood, so the first slide opens on its spot.
import { addSentBreakouts, codeToLayout } from '../lib/share';
import { loadLayout, saveLayout } from '../lib/store';
import { listFields } from '../sandbox/store';
import { layoutKey, textToSpot, type Spot } from './spot';

/** The spot in a slide picture's QR code, or null when the picture has none. */
export async function readSlide(file: Blob): Promise<Spot | null> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return null;
  const { default: jsQR } = await import('jsqr');
  // The code sits in the slide's bottom-right corner: read that part first (quick), then the whole picture.
  const tries = [
    { x: bmp.width / 2, y: bmp.height / 2, w: bmp.width / 2, h: bmp.height / 2 },
    { x: 0, y: 0, w: bmp.width, h: bmp.height },
  ];
  for (const r of tries) {
    const c = document.createElement('canvas');
    const scale = Math.min(1, 1400 / r.w);
    c.width = Math.round(r.w * scale);
    c.height = Math.round(r.h * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    const text = jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' })?.data;
    const spot = text ? textToSpot(text) : null;
    if (spot) return spot;
  }
  return null;
}

/** The field on this device that a slide was taken of: a free one if there is one, else (unless `free`) an event's. */
export async function fieldFor(key: string, free = false): Promise<string | null> {
  const all = await listFields();
  for (const f of free ? all.free : [...all.free, ...all.inEvents]) {
    const l = await loadLayout(f.id);
    if (l && layoutKey(l) === key) return l.id;
  }
  return null;
}

export interface Opened {
  /** The field to open (the slide's, else the layout file's). */
  id?: string;
  spot?: Spot;
  /** Set when nothing could be opened. */
  error?: string;
}

const isLayoutFile = (f: File) => /\.json$/i.test(f.name) || f.type === 'application/json';

/** Opens a pack, slides, or layout files, in any mix. */
export async function openFiles(files: File[]): Promise<Opened> {
  let firstLayout: string | undefined;
  for (const f of files.filter(isLayoutFile)) {
    let l;
    const text = await f.text();
    try {
      l = codeToLayout(text);
    } catch {
      continue;
    }
    // A layout file someone sent is theirs to look at, so it's never swapped for an event's own field.
    const have = await fieldFor(layoutKey(l), true);
    if (!have) await saveLayout(l);
    await addSentBreakouts(have ?? l.id, text);
    firstLayout ??= have ?? l.id;
  }
  let spot: Spot | null = null;
  for (const f of files.filter((x) => !isLayoutFile(x))) {
    spot = await readSlide(f);
    if (spot) break;
  }
  if (spot) {
    const id = await fieldFor(spot.key);
    if (id) return { id, spot };
    if (!firstLayout) return { error: "This slide's layout isn't on this device yet. Pick the layout file from the pack too (it ends in .json)." };
  }
  if (firstLayout) return { id: firstLayout };
  return { error: files.some((x) => !isLayoutFile(x)) ? "That picture isn't a field slide (no code on it)." : 'That file is not a field layout.' };
}
