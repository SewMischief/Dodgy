import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localPart, restorePlan, type BackupFile } from './backup.ts';

const file: BackupFile = { dodgy: 'backup', v: 1, at: 1, idb: [['layout:a', { id: 'a' }]], local: { 'dodgy:rosters:tour': 'T1', 'other:x': 'no' } };

test('restore keeps the device first, settings included, so undo brings them back', () => {
  const now: Array<[IDBValidKey, unknown]> = [['layout:b', { id: 'b' }], ['bunker-icons', 'cache'], ['backup:pre-events-v1', 'old']];
  const plan = restorePlan(now, { 'dodgy:rosters:tour': 'T9', 'dodgy:gone': '1' }, file, 5);
  const before = plan.idb.find(([k]) => k === 'backup:before-restore')![1] as BackupFile;
  assert.deepEqual(before.idb, [['layout:b', { id: 'b' }]]);
  assert.deepEqual(before.local, { 'dodgy:rosters:tour': 'T9', 'dodgy:gone': '1' });
  assert.ok(plan.idb.some(([k]) => k === 'backup:pre-events-v1'), 'older safety copies stay');
  assert.ok(plan.idb.some(([k]) => k === 'layout:a'));
  assert.ok(!plan.idb.some(([k]) => k === 'layout:b'), 'nothing from before mixes in');
});

test('restore leaves settings exactly as the file had them', () => {
  const plan = restorePlan([], { 'dodgy:gone': '1', 'dodgy:rosters:tour': 'T9' }, file);
  assert.deepEqual(plan.local, { 'dodgy:rosters:tour': 'T1' });
  assert.deepEqual(plan.removeLocal, ['dodgy:gone']);
});

test('undoing a restore restores the settings it replaced', () => {
  const first = restorePlan([], { 'dodgy:rosters:tour': 'T9' }, file);
  const before = first.idb.find(([k]) => k === 'backup:before-restore')![1] as BackupFile;
  const undo = restorePlan(first.idb, first.local, before);
  assert.deepEqual(undo.local, { 'dodgy:rosters:tour': 'T9' });
});

test('a backup leaves out where Track was left open', () => {
  const m = new Map([['dodgy:track:screen', 'x'], ['dodgy:rosters:tour', 'T1'], ['nope', '1']]);
  const store = { length: m.size, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null };
  assert.deepEqual(localPart(store), { 'dodgy:rosters:tour': 'T1' });
});
