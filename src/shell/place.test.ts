import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forgetPlace, loadPlace, openAt, PLACE_KEY, reopened, savePlace } from './place.ts';

const store = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

test('one saved place: what is saved comes back', () => {
  const s = store();
  savePlace(s, { name: 'archive' });
  assert.deepEqual(loadPlace(s), { name: 'archive' });
});

test("Track's old saved page is taken over once, and the old key goes", () => {
  const s = store();
  s.m.set('dodgy:track:screen', JSON.stringify({ name: 'match', id: 'm1' }));
  assert.deepEqual(loadPlace(s), { name: 'track', start: { name: 'match', id: 'm1' }, title: 'Scout' });
  assert.ok(!s.m.has('dodgy:track:screen'));
  assert.ok(s.m.has(PLACE_KEY));
});

test('a fresh start reopens only a game being tracked; a reload reopens anything', () => {
  const match = { name: 'track', start: { name: 'match', id: 'm1' }, title: 'Scout' } as const;
  assert.deepEqual(openAt(match, false), match);
  assert.equal(openAt({ name: 'archive' }, false), null);
  assert.deepEqual(openAt({ name: 'archive' }, true), { name: 'archive' });
  assert.equal(openAt(null, true), null);
});

test('reopened tells a reload from a fresh start', () => {
  const s = store();
  assert.equal(reopened(s), false);
  assert.equal(reopened(s), true);
});

test('forgetting clears both the place and the old Track key', () => {
  const s = store();
  s.m.set(PLACE_KEY, '{}');
  s.m.set('dodgy:track:screen', '{}');
  forgetPlace(s);
  assert.equal(s.m.size, 0);
});

test('a saved Track page reads as Scout (Goldy, Dec 16: Scout everywhere)', () => {
  const s = store();
  s.m.set(PLACE_KEY, JSON.stringify({ name: 'track', title: 'Track' }));
  assert.equal((loadPlace(s) as { title?: string }).title, 'Scout');
});

test('a device last left on the Home tile page, gone since v3.66, reopens on its events', () => {
  const s = store();
  s.m.set(PLACE_KEY, JSON.stringify({ name: 'hometile' }));
  assert.deepEqual(loadPlace(s), { name: 'layouts' });
});
