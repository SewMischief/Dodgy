// A roster pasted as a list: who is new, and who is there already.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Player } from './types.ts';

const { addPasted, parseRoster } = await import('./pbleagues.ts');

const LIST = '12 John Smith\n#7, Jane Roe\nMax Mustermann 99\nAda Byron';
const paste = (there: Player[], text: string) => addPasted(there, parseRoster(text));
const rows = (ps: Player[]) => ps.map((p) => `${p.number} ${p.name}`.trim());

test('a list pasted a second time adds nobody', () => {
  const once = paste([], LIST);
  assert.deepEqual(rows(once), ['12 John Smith', '7 Jane Roe', '99 Max Mustermann', 'Ada Byron']);
  assert.equal(new Set(once.map((p) => p.id)).size, 4);
  assert.deepEqual(paste(once, LIST), once);
});

test('only the names that aren’t there yet are added, however they’re typed', () => {
  const there = paste([], LIST);
  assert.deepEqual(rows(paste(there, '12 JOHN  SMITH\nNew Guy 5')), [...rows(there), '5 New Guy']);
});

test('a pasted number fills in a blank one, and never changes one that’s there', () => {
  const there: Player[] = [{ id: 'a', number: '', name: 'Ada Byron', notes: 'Lefty' }, { id: 'j', number: '12', name: 'John Smith' }];
  assert.deepEqual(paste(there, '31 Ada Byron\n44 John Smith'), [{ id: 'a', number: '31', name: 'Ada Byron', notes: 'Lefty' }, { id: 'j', number: '12', name: 'John Smith' }]);
});
