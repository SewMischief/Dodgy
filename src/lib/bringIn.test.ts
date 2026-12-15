import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kindOf } from './bringIn.ts';

test('Import tells every Dodgy file apart', () => {
  assert.equal(kindOf(JSON.stringify({ dodgy: 'backup', v: 1, idb: [] })), 'backup');
  assert.equal(kindOf(JSON.stringify({ dodgy: 'match', v: 1 })), 'track');
  assert.equal(kindOf(JSON.stringify({ dodgy: 'tournament', v: 1 })), 'track');
  assert.equal(kindOf(JSON.stringify({ dodgy: 'bundle', v: 1, items: [] })), 'track');
  assert.equal(kindOf(JSON.stringify({ dodgyArchive: 1, event: {} })), 'archive');
  assert.equal(kindOf(JSON.stringify({ v: 1, kind: 'dodgy-notes', notes: [] })), 'notes');
  assert.equal(kindOf(JSON.stringify({ v: 1, kind: 'dodgy-watch', games: [] })), 'watch');
  assert.equal(kindOf(JSON.stringify({ v: 1, name: 'x', bunkers: [] })), 'layout');
  assert.equal(kindOf('  DODGY1:abc'), 'layout');
});

test('anything else is not a Dodgy file', () => {
  assert.equal(kindOf('hello'), 'unknown');
  assert.equal(kindOf('null'), 'unknown');
  assert.equal(kindOf(JSON.stringify({ some: 'thing' })), 'unknown');
  assert.equal(kindOf('[1,2]'), 'unknown');
});
