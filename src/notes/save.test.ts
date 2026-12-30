// Notes on a device that's out of room: "Saved" is only said once one is in, and until then no words are lost.
import { after, afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { fullAfter, roomAgain } from '../../scripts/test-device.mjs';
import type { Layout, LayoutNote } from '../lib/types';

const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
globalThis.document = doc as unknown as Document;
globalThis.window = globalThis as unknown as Window & typeof globalThis;
const { clear, get } = await import('idb-keyval');
const { isUnsaved, lateEntries } = await import('../track/unsaved.ts');
const { keepDraft, loadGeneral, saveDraft, saveNote } = await import('./save.ts');
const { allNotes } = await import('./all.ts');
const { addNote, listNotes } = await import('../track/gameNotesStore.ts');
const { keepTeamFile, loadTeamFile, moveTeamFile, saveTeamFile } = await import('../track/teams.ts');
const { loadLayout, saveLayout } = await import('../lib/store.ts');

const note = (id: string, text: string) => ({ id, text, at: 1 }) as LayoutNote;
const words = (list: Array<{ text: string }> = []) => list.map((n) => n.text);
/** What's really on the device, whatever still waits. */
const onDevice = async () => words(await get('notes:general'));
const draft = () => JSON.parse(localStorage.getItem('dodgy:note-draft') ?? 'null')?.note.text;

const settle = () => new Promise((done) => setTimeout(done, 60));
/** Room was made, and Dodgy comes back on screen. */
const room = async () => {
  roomAgain();
  doc.dispatchEvent(new Event('visibilitychange'));
  await settle();
};
beforeEach(async () => {
  assert.equal(isUnsaved(), false, 'nothing is left from the test before');
  await clear();
  localStorage.clear();
});
afterEach(room);
after(roomAgain);

test('quick notes with no room wait, are in the list meanwhile, and go in once there’s room', async () => {
  assert.equal(await saveNote(note('a', 'one')), true);
  fullAfter(0);
  assert.deepEqual([await saveNote(note('b', 'two')), await saveNote(note('c', 'three')), isUnsaved()], [false, false, true]);
  assert.deepEqual([await onDevice(), words(await loadGeneral())], [['one'], ['one', 'two', 'three']]);
  assert.deepEqual(words((await lateEntries())[0][1] as LayoutNote[]), ['one', 'two', 'three'], 'a backup made meanwhile has them');
  await saveNote(note('a', ''));
  assert.deepEqual(words(await loadGeneral()), ['two', 'three'], 'one deleted meanwhile is gone');
  await room();
  assert.deepEqual([isUnsaved(), await onDevice()], [false, ['two', 'three']]);
});

test('a quick note and a recording in Scout that both wait are never mixed up', async () => {
  fullAfter(0);
  await saveNote(note('q', 'Bring chalk'));
  await addNote({ matchId: 'g', pointId: 'p', phase: 0, beat: 1, kind: 'text', at: 1, text: 'Loud side' });
  const both = async () => [words(await loadGeneral()), (await listNotes()).map((n) => n.text)];
  assert.deepEqual(await both(), [['Bring chalk'], ['Loud side']]);
  await room();
  assert.deepEqual(await both(), [['Bring chalk'], ['Loud side']]);
});

test('a team’s notes and its players’ wait too, together', async () => {
  await keepTeamFile({ key: 'heat', plan: 'Press', notes: [], updatedAt: 1 });
  fullAfter(0);
  assert.equal(await saveNote(note('t', 'Loud side'), { team: 'heat' }), false);
  assert.equal(await saveNote(note('p', 'Goes wide'), { team: 'heat', player: 'smith' }), false);
  assert.equal(await saveNote(note('n', 'New here'), { team: 'aces' }), false);
  const has = (f: Awaited<ReturnType<typeof loadTeamFile>>) => [f.plan, words(f.notes), words(f.players?.smith.notes)];
  const all = ['Press', ['Loud side'], ['Goes wide']];
  assert.deepEqual(has(await loadTeamFile('heat')), all);
  assert.deepEqual(words((await allNotes([])).map((r) => r.note)).sort(), ['Goes wide', 'Loud side', 'New here'], 'the list of all notes has them');
  assert.deepEqual((await get('track:teamfile:heat')).notes, []);
  await room();
  assert.deepEqual(has(await get('track:teamfile:heat')), all);
  // One changed elsewhere before there's room is newer, and stays.
  fullAfter(0);
  await saveNote(note('t', 'waits'), { team: 'heat' });
  roomAgain();
  await saveTeamFile({ ...(await loadTeamFile('heat')), notes: [note('t', 'changed elsewhere')] });
  await room();
  assert.deepEqual(words((await get('track:teamfile:heat')).notes), ['changed elsewhere']);
});

test('a team that moves to a new key takes what waits with it, and a move with no room changes nothing', async () => {
  await keepTeamFile({ key: 'heat', notes: [note('t', 'one')], updatedAt: 1 });
  fullAfter(0);
  await saveNote(note('u', 'two'), { team: 'heat' });
  await assert.rejects(moveTeamFile('heat', 'id:h'));
  assert.deepEqual([words((await loadTeamFile('heat')).notes), await get('track:teamfile:id:h')], [['two', 'one'], undefined]);
  roomAgain();
  await moveTeamFile('heat', 'id:h');
  await room();
  assert.deepEqual([words((await get('track:teamfile:id:h')).notes), await get('track:teamfile:heat')], [['two', 'one'], undefined]);
});

test('a note on a field that isn’t open says it isn’t in, and the next ones still go in', async () => {
  await saveLayout({ id: 'f', name: 'Field', bunkers: [], zones: [], marks: [], updatedAt: 1 } as unknown as Layout);
  fullAfter(0);
  await assert.rejects(saveNote(note('x', 'far corner'), { layout: 'f' }));
  roomAgain();
  const two = [note('y', 'near corner'), note('z', 'middle')].map((n) => saveNote(n, { layout: 'f' }));
  assert.deepEqual(await Promise.all(two), [true, true]);
  assert.deepEqual(words((await loadLayout('f'))!.notes), ['near corner', 'middle'], 'two at once both stay');
});

test('the last words typed stay for the next time Dodgy opens, until they’re in', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const opens = async () => {
    saveDraft();
    t.mock.timers.tick(1500);
    for (let i = 0; i < 50; i++) await new Promise(setImmediate);
    t.mock.timers.tick(1000);
  };
  keepDraft(note('d', 'back dorito'));
  fullAfter(0);
  await opens();
  assert.equal(draft(), 'back dorito');
  roomAgain();
  await opens();
  assert.deepEqual([draft(), await onDevice()], [undefined, ['back dorito']]);
  t.mock.timers.reset();
});
