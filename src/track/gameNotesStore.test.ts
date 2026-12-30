// Notes on the same device's storage the app uses.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { clear } = await import('idb-keyval');
const { addNote, listNotes, patchNote } = await import('./gameNotesStore.ts');

beforeEach(() => clear());

const at = { matchId: 'm', pointId: 'p', phase: 0, beat: 1 };

test('notes saved and changed at the same moment are all kept', async () => {
  const first = await addNote({ ...at, kind: 'text', at: 1, text: 'one' });
  // The phone has heard one talk while the next one is being saved.
  await Promise.all([
    patchNote(first.id, { heard: 'one' }),
    addNote({ ...at, kind: 'text', at: 2, text: 'two' }),
    patchNote(first.id, { general: 'point' }),
    addNote({ ...at, kind: 'text', at: 3, text: 'three' }),
  ]);
  const all = await listNotes();
  assert.deepEqual(all.map((n) => n.text).sort(), ['one', 'three', 'two']);
  assert.deepEqual([all[0].heard, all[0].general], ['one', 'point']);
});
