// Opening what a teammate sent (Slide-A): a pack (slides plus the layout file), one slide, or a layout file.
// Layout files are added to Fields (once: a field that already has everything in the file is used, not copied again).
// Each slide's QR code says which layout and where the camera stood, so the first slide opens on its spot.
import { cleanBunkers, cleanEvent, cleanMarks, cleanNotes, cleanZones } from '../lib/importCheck';
import { addSentBreakouts, codeToLayout } from '../lib/share';
import { SOLO } from '../lib/solo';
import { loadLayout, saveLayout } from '../lib/store';
import type { Layout } from '../lib/types';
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

/** The field on this device that a slide was taken of: a free one if there is one, else an event's. */
export async function fieldFor(key: string): Promise<string | null> {
  const all = await listFields();
  for (const f of [...all.free, ...all.inEvents]) {
    const l = await loadLayout(f.id);
    if (l && layoutKey(l) === key) return l.id;
  }
  return null;
}

/** Everything a layout has besides where its bunkers stand, one text for each thing. Ids don't count: a copy can have new ones. */
function thingsOn(l: Layout): string[] {
  const text = ({ id: _id, ...rest }: { id: string }) => JSON.stringify(rest);
  return [
    ...cleanBunkers(l.bunkers).flatMap(({ typeId, x, y, orientation, over, name, name2, nameAt, pub, air, body, cap }) =>
      Object.entries({ orientation, over, name, name2, nameAt, pub, air, body, cap }).filter(([, v]) => v).map((e) => JSON.stringify([typeId, Math.round(x * 10), Math.round(y * 10), ...e])),
    ),
    ...cleanZones(l.zones).map(text),
    ...cleanMarks(l.marks).map(({ locked: _locked, at: _at, ...m }) => text(m)),
    ...cleanNotes((l.notes ?? []).filter((n) => n.team)).map((n) => 'note ' + n.text),
    ...Object.entries(cleanEvent(l.event) ?? {}).filter(([, v]) => v).map((e) => JSON.stringify(e)),
  ];
}

/** Whether a field here already has everything in a file, so nothing is lost by opening it instead. */
function hasAll(mine: Layout, file: Layout): boolean {
  if (layoutKey(mine) !== layoutKey(file)) return false;
  const here = new Set(thingsOn(mine));
  const sent = thingsOn(file);
  return sent.length ? sent.every((t) => here.has(t)) : mine.name === file.name;
}

/**
 * The field to open for a layout someone sent: it's added to Fields, unless one there already has everything in it. It's
 * theirs to look at, so an event's own field never stands in for it, and it never changes one of yours. Its breakouts
 * come in next (addSentBreakouts), beside any that field has.
 */
export async function openSent(file: Layout): Promise<string> {
  const { free } = await listFields();
  for (const f of free) {
    const l = await loadLayout(f.id);
    if (l && hasAll(l, file)) return l.id;
  }
  const taken = new Set(free.map((f) => f.name));
  const base = file.name.replace(/ \(\d+\)$/, '');
  let name = file.name;
  for (let n = 2; taken.has(name); n++) name = `${base} (${n})`;
  await saveLayout({ ...file, name });
  return file.id;
}

export interface Opened {
  /** The field to open (the slide's, else the layout file's). */
  id?: string;
  spot?: Spot;
  /** Set when nothing could be opened. */
  error?: string;
}

/** Field Day calls a slide a picture (Goldy, Jan 2). */
const SAYS = SOLO
  ? { noField: "This picture's field isn't on this device yet. Pick the field's file too (it ends in .json).", noCode: "That picture isn't from Field Day (it has no code on it)." }
  : { noField: "This slide's layout isn't on this device yet. Pick the layout file from the pack too (it ends in .json).", noCode: "That picture isn't a field slide (no code on it)." };

const isLayoutFile = (f: File) => /\.json$/i.test(f.name) || f.type === 'application/json';

/** Opens a pack, slides, or layout files, in any mix. */
export async function openFiles(files: File[]): Promise<Opened> {
  const sent: Array<{ id: string; key: string }> = [];
  let error: string | undefined;
  for (const f of files.filter(isLayoutFile)) {
    let l, text;
    try {
      text = await f.text();
      l = codeToLayout(text);
    } catch (e) {
      error ??= (e as Error).message;
      continue;
    }
    const id = await openSent(l);
    await addSentBreakouts(id, text);
    sent.push({ id, key: layoutKey(l) });
  }
  let spot: Spot | null = null;
  for (const f of files.filter((x) => !isLayoutFile(x))) {
    spot = await readSlide(f);
    if (spot) break;
  }
  if (spot) {
    // A pack's slide opens on the pack's own layout, with its lines, not on another field with the same bunkers.
    const id = sent.find((s) => s.key === spot.key)?.id ?? (await fieldFor(spot.key));
    if (id) return { id, spot };
    if (!sent.length) return { error: SAYS.noField };
  }
  if (sent.length) return { id: sent[0].id };
  return { error: error ?? SAYS.noCode };
}
