// Notes on the same device's storage the app uses.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { clear, get, keys } = await import('idb-keyval');
const { NOTES_INDEX } = await import('./gameNotes.ts');
const { addNote, clipAudio, deleteGameNotes, listNotes, patchNote } = await import('./gameNotesStore.ts');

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

test('a recording is saved with its note, or not at all when Dodgy closes in the middle', async () => {
  const kept = await addNote({ ...at, kind: 'clip', at: 1 }, 'data:audio/mp4;base64,AA');
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (value, key) {
    const saved = put.call(this, value, key);
    if (key === NOTES_INDEX) this.transaction.abort();
    return saved;
  };
  await addNote({ ...at, matchId: 'closed', kind: 'clip', at: 2 }, 'data:audio/mp4;base64,BB');
  IDBObjectStore.prototype.put = put;
  assert.deepEqual(await get(NOTES_INDEX), [kept]);
  assert.equal(await clipAudio(kept.id), 'data:audio/mp4;base64,AA');
  assert.equal((await keys()).length, 2, 'no sound is left that nothing points to');
  // Dodgy is still open here, so it waits to be saved (unsaved.test.ts).
  await deleteGameNotes(['closed']);
});
