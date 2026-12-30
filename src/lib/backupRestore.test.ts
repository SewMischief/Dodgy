import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fullAfter, roomAgain, settingsLimit } from '../../scripts/test-device.mjs';

const { clear, createStore, entries, get, set } = await import('idb-keyval');
const { backupFile, beforeRestore, readBackup, restoreBackup } = await import('./backup.ts');

beforeEach(async () => {
  await clear();
  localStorage.clear();
});
afterEach(() => {
  roomAgain();
  settingsLimit.chars = Infinity;
});

const file = { dodgy: 'backup' as const, v: 1 as const, at: 1, idb: [['layout:a', { id: 'a' }], ['layout:b', { id: 'b' }]] as Array<[string, unknown]>, local: { 'dodgy:look': 'lodge' } };
const mine = async () => {
  await set('layout:mine', { id: 'mine' });
  await set('photo:p', 'data:photo');
  localStorage.setItem('dodgy:look', 'clear');
};

test('a restore that runs out of room changes nothing on the device', async () => {
  await mine();
  const before = await entries();
  for (const room of [0, 1, 2]) {
    fullAfter(room);
    await assert.rejects(restoreBackup(file), /nothing on this device was changed/);
    roomAgain();
    assert.deepEqual(await entries(), before, `all there after ${room} writes`);
    assert.equal(localStorage.getItem('dodgy:look'), 'clear');
  }
});

test('a restore whose settings don’t fit changes nothing either', async () => {
  await mine();
  const before = await entries();
  settingsLimit.chars = 10;
  await assert.rejects(restoreBackup({ ...file, local: { 'dodgy:look': 'lodge', 'dodgy:z': 'x'.repeat(50) } }), /nothing on this device was changed/);
  assert.deepEqual(await entries(), before);
  assert.equal(localStorage.getItem('dodgy:look'), 'clear');
  assert.equal(localStorage.getItem('dodgy:z'), null);
});

test('a restore replaces everything, and Undo puts it back', async () => {
  await mine();
  await restoreBackup(file);
  assert.deepEqual((await entries()).map(([k]) => k), ['backup:before-restore', 'layout:a', 'layout:b']);
  assert.equal(localStorage.getItem('dodgy:look'), 'lodge');
  await restoreBackup(readBackup(JSON.stringify(await beforeRestore())).file);
  assert.deepEqual(await get('layout:mine'), { id: 'mine' });
  assert.equal(await get('layout:a'), undefined);
  assert.equal(localStorage.getItem('dodgy:look'), 'clear');
});

test('Field Day’s restore goes to its own data and leaves Dodgy’s alone', async () => {
  await mine();
  await restoreBackup({ ...file, field: true });
  assert.deepEqual(await get('layout:mine'), { id: 'mine' });
  assert.deepEqual(await get('layout:a', createStore('dodgy-field', 'keyval')), { id: 'a' });
});

test('Home’s own picture and slides survive a backup, a restore, and its Undo', async () => {
  const bytes = Uint8Array.from({ length: 70000 }, (_, i) => i % 256);
  const picture = new Blob([bytes], { type: 'image/jpeg' });
  await set('home-bg-picture', picture);
  await set('home-bg-slides', [picture, picture]);
  const same = async (b: unknown) => {
    assert.ok(b instanceof Blob);
    assert.equal(b.type, 'image/jpeg');
    assert.deepEqual(new Uint8Array(await b.arrayBuffer()), bytes);
  };
  const text = await (await backupFile()).text();
  await clear();
  await restoreBackup(readBackup(text).file);
  await same(await get('home-bg-picture'));
  for (const b of (await get('home-bg-slides')) as Blob[]) await same(b);

  await restoreBackup(file);
  await restoreBackup(readBackup(JSON.stringify(await beforeRestore())).file);
  await same(await get('home-bg-picture'));
});

test('quick notes of every kind come back from a backup, the ones just for you too', async () => {
  const mineOnly = { id: 'n1', text: 'Mine only', at: 1, about: { kind: 'bunker', id: 'w', name: 'Center', type: 'giantwedge' } };
  const saved = {
    'layout:a': { id: 'a', notes: [mineOnly] },
    'notes:general': [{ id: 'g', text: 'General', at: 2 }],
    'track:teamfile:red': { key: 'red', notes: [], players: { zach: { notes: [{ id: 'p', text: 'Fast', at: 3 }] } }, updatedAt: 1 },
  };
  for (const [k, v] of Object.entries(saved)) await set(k, v);
  const text = await (await backupFile()).text();
  await clear();
  await restoreBackup(readBackup(text).file);
  for (const [k, v] of Object.entries(saved)) assert.deepEqual(await get(k), v);
});

test('the lines drawn in Teach the AI are in a backup, and come back from it', async () => {
  const { loadLines, saveLines } = await import('../play/lines.ts');
  const lines = [{ k: 'run' as const, to: [22, 98] as [number, number], often: 2 as const }];
  saveLines('wc26', lines);
  const text = await (await backupFile()).text();
  localStorage.clear();
  assert.deepEqual(loadLines('wc26'), []);
  await restoreBackup(readBackup(text).file);
  assert.deepEqual(loadLines('wc26'), lines);
});
