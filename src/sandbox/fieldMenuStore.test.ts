import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFieldMenuStore } from './fieldMenuStore.ts';

const sec = (title: string) => ({ title, items: [] });

test('the field menu lists each open view’s options, and drops a view’s when it closes', () => {
  const s = makeFieldMenuStore();
  let calls = 0;
  const off = s.subscribe(() => calls++);
  s.set('walk-3d', [sec('Show'), sec('Draw')]);
  s.set('make-3d', [sec('View')]);
  assert.deepEqual(s.get().map((x) => x.title), ['Show', 'Draw', 'View']);
  // A view hands over its newest options in place, keeping its spot in the list.
  s.set('walk-3d', [sec('Show')]);
  assert.deepEqual(s.get().map((x) => x.title), ['Show', 'View']);
  s.set('walk-3d', null);
  assert.deepEqual(s.get().map((x) => x.title), ['View']);
  assert.equal(calls, 4);
  off();
  s.set('make-3d', null);
  assert.equal(calls, 4);
  assert.deepEqual(s.get(), []);
});
