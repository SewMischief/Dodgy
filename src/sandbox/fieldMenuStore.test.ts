import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveFields, makeFieldMenuStore } from './fieldMenuStore.ts';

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

// Field Day review FD-R5 (Dec 19): the ☰ menu said "0 bunkers" right after bunkers went on the field.
test('the menu counts the open field’s bunkers as they are now', () => {
  const saved = [
    { id: 'a', name: 'New field', updatedAt: 1, count: 0, event: '', start: '' },
    { id: 'b', name: 'Other', updatedAt: 1, count: 5, event: '', start: '' },
  ];
  const now = liveFields(saved, 'a', 12);
  assert.equal(now[0].count, 12);
  assert.equal(now[1], saved[1]);
  assert.equal(liveFields(saved, 'b', 5)[1], saved[1]);
});
