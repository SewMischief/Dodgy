import type { Layout, LayoutNote, Mark } from './types';
import { cameIn, cleanBunkers, cleanEvent, cleanMarks, cleanNotes, cleanZones } from './importCheck';
import { cleanStartBoxes } from './startBoxes';
import type { Breakout } from '../track/types';
import { newId } from './store';
import { checkMade, made } from './version';
import { creditMarks, sentMarks } from './layerShare';
import { breakoutToShare, toShare } from '../notes/about';

// Share a layout as a copy-and-paste code or as a .dodgy.json file. Both carry everything anyone else may have:
// bunkers, zones, field walk layers, our saved breakouts, the team's notes, and the tournament's name, place, and dates.
const PREFIX = 'DODGY1:';

/** Field Day has no saved breakouts, and shows no notes: it neither keeps nor sends on the ones a file from Dodgy has. */
const SOLO = import.meta.env?.MODE === 'field';
const breakoutFile = SOLO ? null : () => import('../track/breakoutFile');

function payload(l: Layout, breakouts: Breakout[] = []) {
  const { event, notes, marks } = toShare(l);
  return { v: 1, made: made(), name: l.name, event, bunkers: l.bunkers, ...(l.startBoxes && { startBoxes: l.startBoxes }), zones: l.zones, marks, notes: SOLO ? [] : notes, ...(breakouts.length && { breakouts: breakouts.map(breakoutToShare) }) };
}

/** `breakouts` are our saved ones on this layout (src/track/ours.ts). */
export function layoutToCode(l: Layout, breakouts?: Breakout[]): string {
  const json = JSON.stringify(payload(l, breakouts));
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return PREFIX + btoa(bin);
}

function read(text: string): Partial<ReturnType<typeof payload>> {
  const t = text.trim();
  let data: Partial<ReturnType<typeof payload>> | undefined;
  try {
    data = JSON.parse(t.startsWith(PREFIX) ? new TextDecoder().decode(Uint8Array.from(atob(t.slice(PREFIX.length).replace(/\s+/g, '')), (c) => c.charCodeAt(0))) : t);
  } catch {
    /* said below, in plain words */
  }
  if (!data || !Array.isArray(data.bunkers)) throw new Error('That doesn’t look like a layout.');
  checkMade(data);
  return data;
}

/** Adds the breakouts in a layout file or code to the field it was opened as. */
export async function addSentBreakouts(id: string, text: string): Promise<void> {
  const { breakouts } = read(text);
  if (breakouts && breakoutFile) await (await breakoutFile()).addBreakouts(id, breakouts);
}

export function codeToLayout(text: string): Layout {
  const data = read(text);
  const now = Date.now();
  const startBoxes = cleanStartBoxes(data.startBoxes);
  // Everything from the file is checked first (src/lib/importCheck.ts), so a broken file can't crash a screen.
  return {
    id: newId(),
    name: (typeof data.name === 'string' && data.name.trim() ? data.name : 'Imported layout').slice(0, 200),
    createdAt: now,
    updatedAt: now,
    bunkers: cleanBunkers(data.bunkers),
    ...(startBoxes && { startBoxes }),
    zones: cleanZones(data.zones),
    marks: cameIn(cleanMarks(data.marks)),
    notes: cleanNotes(!SOLO && Array.isArray(data.notes) ? (data.notes as unknown[]).filter((n) => !!n && (n as LayoutNote).team === true) : []),
    event: cleanEvent(data.event),
  };
}

export const safeFileName = (s: string) => (s || 'layout').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'layout';

export function layoutFile(l: Layout, breakouts?: Breakout[]): File {
  return new File([JSON.stringify(payload(l, breakouts), null, 2)], safeFileName(l.name) + '.dodgy.json', { type: 'application/json' });
}

/** Shares files with the iPad share sheet (Save to Files, AirDrop, Messages…), or downloads them. */
export async function shareFiles(files: File[], title: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare && nav.canShare({ files })) {
    try {
      await navigator.share({ files, title });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      /* fall back to download */
    }
  }
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return 'downloaded';
}

export async function shareLayoutFile(l: Layout, breakouts?: Breakout[]): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const ours = breakouts ?? (SOLO ? [] : await (await import('../track/ours')).loadOurs(l.id));
  return shareFiles([layoutFile(l, ours)], l.name);
}

export async function dataUrlToFile(url: string, name: string): Promise<File> {
  const blob = await (await fetch(url)).blob();
  return new File([blob], name, { type: blob.type || 'image/png' });
}

// Team notes on their own: a small file sent with AirDrop, Messages or Files. No servers.
const NOTES_KIND = 'dodgy-notes';

export function notesFile(l: Layout): File {
  const notes = (l.notes ?? []).filter((n) => n.team);
  const body = { v: 1, made: made(), kind: NOTES_KIND, layout: l.name, notes };
  return new File([JSON.stringify(body, null, 2)], safeFileName(l.name) + '-team-notes.dodgy.json', { type: 'application/json' });
}

/** Reads a team notes file, or the team notes inside a shared layout file. */
export function notesFromText(text: string): LayoutNote[] {
  const data = JSON.parse(text);
  checkMade(data);
  const list = Array.isArray(data?.notes) ? data.notes : null;
  if (!list) throw new Error('No team notes in that file.');
  return cleanNotes(list);
}

/** Adds notes that aren't here yet (matched by id) and keeps everything already here. */
export function mergeNotes(mine: LayoutNote[], incoming: LayoutNote[]): { notes: LayoutNote[]; added: number } {
  const have = new Set(mine.map((n) => n.id));
  const fresh = incoming.filter((n) => !have.has(n.id));
  return { notes: [...mine, ...fresh].sort((a, b) => a.at - b.at), added: fresh.length };
}

// Plan layers on their own (Goldy, Dec 20): a coach sends lanes, bounces, and breakouts; a player adds them onto
// their own copy of the field, draws more, and sends theirs around. Each line keeps who drew it.
const LAYERS_KIND = 'dodgy-layers';

export function layersFile(l: Layout, me: string): File {
  const body = { v: 1, made: made(), kind: LAYERS_KIND, layout: l.name, marks: creditMarks(sentMarks(l.marks), me) };
  return new File([JSON.stringify(body, null, 2)], safeFileName(l.name) + '-layers.dodgy.json', { type: 'application/json' });
}

/** Reads a layers file, or the layers inside a shared layout file. */
export function layersFromText(text: string): Mark[] {
  const data = JSON.parse(text);
  checkMade(data);
  const marks = cleanMarks(data?.marks);
  if (!marks.length) throw new Error('No layers in that file.');
  return marks;
}
