import '../../scripts/test-device.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { get, keys, set } from 'idb-keyval';
import type { Rulebook } from './types.ts';

for (const id of ['a', 'b']) localStorage.setItem('dodgy:rules-pos:' + id, '1.1');
const { addOwn, asBook, loadOwn, removeOwn, renameOwn } = await import('./own.ts');
const text = (id: string): Rulebook => ({ id, title: id + '.pdf', subtitle: '', year: '', page: '', pdf: '', extracted: '', chapters: [] });

test('an added rulebook can be renamed and deleted, and only its own notes go with it', async () => {
  assert.deepEqual(await loadOwn(), []);
  for (const id of ['a', 'b']) await addOwn({ id, name: 'Book ' + id, added: 1, has: '' }, text(id));
  await renameOwn('b', 'League');
  assert.deepEqual((await loadOwn()).map((b) => b.name), ['Book a', 'League']);
  const book = asBook((await loadOwn())[1]);
  assert.equal(((await book.load()).default as Rulebook).title, 'b.pdf');
  await set('rules:marks', { 'a:1.1': { at: 1 }, 'b:1.1': { at: 1 }, 'nxl-pro:1.1.1': { at: 1 } });
  await removeOwn('a');
  assert.deepEqual((await loadOwn()).map((b) => b.id), ['b']);
  assert.deepEqual(Object.keys((await get('rules:marks'))!), ['b:1.1', 'nxl-pro:1.1.1']);
  assert.ok(!(await keys()).includes('rules:own:a'));
  assert.deepEqual([localStorage.getItem('dodgy:rules-pos:a'), localStorage.getItem('dodgy:rules-pos:b')], [null, '1.1']);
});
