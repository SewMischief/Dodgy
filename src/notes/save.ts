// Saves quick notes where they belong: with their layout, team, or player, or on the general list. An open page has the
// newest copy of its own notes, so its notes go through it; the rest go straight to what's saved on this device.
import { get, update } from 'idb-keyval';
import { loadLayout, saveLayout } from '../lib/store';
import type { LayoutNote } from '../lib/types';
import { withNote } from './about';
import { fileWithNote } from './teamNotes';
import { notesHere, samePlace, type NotePlace } from './box';

/** Notes about nothing in particular. They stay on this device. */
const GENERAL = 'notes:general';
export const loadGeneral = async () => ((await get(GENERAL)) as LayoutNote[] | undefined) ?? [];

let last: Promise<unknown> = Promise.resolve();

/** Adds or changes a note. One with no words is taken out. */
export function saveNote(n: LayoutNote, place?: NotePlace): Promise<unknown> {
  const h = notesHere();
  if (h && place && (samePlace(h.place, place) || ('team' in place && 'team' in h.place && place.team === h.place.team))) {
    h.put(n, 'team' in place ? place.player : undefined);
    return Promise.resolve();
  }
  // One at a time, so two notes never write over each other.
  last = last.then(() => write(n, place)).catch((e) => console.warn('A note could not be saved', e));
  return last;
}

async function write(n: LayoutNote, place?: NotePlace) {
  if (!place) return update<LayoutNote[]>(GENERAL, (l) => withNote(l ?? [], n));
  if ('layout' in place) {
    const l = await loadLayout(place.layout);
    if (l) await saveLayout({ ...l, notes: withNote(l.notes ?? [], n) });
    return;
  }
  const { loadTeamFile, saveTeamFile } = await import('../track/teams');
  await saveTeamFile(fileWithNote(await loadTeamFile(place.team), place.player, n));
}
