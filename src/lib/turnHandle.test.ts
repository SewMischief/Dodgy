import test from 'node:test';
import assert from 'node:assert/strict';
import { magnetTurn, dragTurn, unmirror } from './turnHandle.ts';
import { pickerSort } from './kit.ts';

test('45° on: clicks onto a mark when close, turns freely between', () => {
  assert.equal(magnetTurn(43, true), 45);
  assert.equal(magnetTurn(352.5, true), 0);
  assert.equal(magnetTurn(60, true), 60);
  assert.equal(magnetTurn(-46, true), 315);
});

test('45° off: whole degrees, no clicking', () => {
  assert.equal(magnetTurn(43.4, false), 43);
  assert.equal(magnetTurn(361, false), 1);
});

test('drag turn follows the finger the short way around', () => {
  assert.equal(dragTurn(90, 350, 10, 1), 110);
  assert.equal(dragTurn(90, 10, 350, 1), 70);
  assert.equal(dragTurn(90, 0, 30, -1), 60);
});

test('unmirror deletes the twin and keeps the picked bunker on its own', () => {
  const b = [{ id: 'a', twinId: 'b' }, { id: 'b', twinId: 'a' }, { id: 'c' }];
  assert.deepEqual(unmirror(b, 'a'), [{ id: 'a', twinId: undefined }, { id: 'c' }]);
  assert.equal(unmirror(b, 'c'), b);
});

test('picker pairs big and small side by side', () => {
  const ids = ['can', 'pin', 'wedge', 'brick', 'giantbrick', 'giantwedge', 'clover', 'dorito', 'babydorito', 'snake', 'miniwall', 'temple', 'maya', 'cake'];
  assert.deepEqual(pickerSort(ids.map((id) => ({ id }))).map((t) => t.id), ['giantbrick', 'brick', 'giantwedge', 'wedge', 'dorito', 'babydorito', 'maya', 'temple', 'clover', 'miniwall', 'cake', 'snake', 'can', 'pin']);
});

test('set snake beam angles click too, 45° on or off', () => {
  assert.equal(magnetTurn(31, false, [33, 213]), 33);
  assert.equal(magnetTurn(215, true, [33, 213]), 213);
  assert.equal(magnetTurn(25, false, [33]), 25);
});
