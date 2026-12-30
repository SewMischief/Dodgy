import assert from 'node:assert/strict';
import { test } from 'node:test';
import { couldNotRead, maySave } from './unread.ts';

test('once saved settings couldn’t be read, nothing is saved over them, and the first change says so', () => {
  const said: string[] = [];
  const save = () => maySave('Dodgy', (t) => said.push(t));
  assert.equal(save(), true);
  assert.deepEqual(said, []);
  couldNotRead();
  assert.deepEqual([save(), save()], [false, false]);
  assert.equal(said.length, 1);
  assert.match(said[0], /couldn’t read your saved settings.*won’t be saved/);
});
