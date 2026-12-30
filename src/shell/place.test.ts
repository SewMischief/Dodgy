import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Screen } from './modes.ts';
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

test('every page reopens as itself after a reload', () => {
  const s = store();
  // By name, so a new page has to be here too.
  const pages: { [N in Screen['name']]: Extract<Screen, { name: N }> } = {
    start: { name: 'start' },
    home: { name: 'home' },
    layouts: { name: 'layouts' },
    library: { name: 'library', from: 'libhome' },
    libhome: { name: 'libhome' },
    archive: { name: 'archive' },
    review: { name: 'review', game: 'k1' },
    profile: { name: 'profile' },
    track: { name: 'track', start: { name: 'stats', back: { name: 'home' } }, title: 'Scout' },
    rules: { name: 'rules' },
    team: { name: 'team', page: 'trip' },
    rosters: { name: 'rosters', from: 'team' },
    teams: { name: 'teams', team: 'heat' },
    event: { name: 'event', id: 'e1' },
    plans: { name: 'plans', from: { id: 'l1', name: 'Field' } },
    sandbox: { name: 'sandbox', open: { id: 'l1', mode: 'plan' }, back: { name: 'home' } },
  };
  for (const page of Object.values(pages)) {
    savePlace(s, page);
    assert.deepEqual(loadPlace(s), page);
  }
});

test('inside Scout, the page that was called review is Stats', () => {
  const s = store();
  const old = { name: 'match', id: 'm1', back: { name: 'review', tab: 'teams', back: { name: 'home' } } };
  const now = { ...old, back: { ...old.back, name: 'stats' } };
  s.m.set(PLACE_KEY, JSON.stringify({ name: 'track', start: old, title: 'Track' }));
  assert.deepEqual(loadPlace(s), { name: 'track', start: now, title: 'Scout' });
  s.m.set(PLACE_KEY, JSON.stringify({ name: 'track', start: old.back, title: 'Track' }));
  assert.deepEqual(loadPlace(s), { name: 'track', start: now.back, title: 'Scout' });
  s.m.set('dodgy:track:screen', JSON.stringify({ name: 'review' }));
  assert.deepEqual(loadPlace(s), { name: 'track', start: { name: 'stats' }, title: 'Scout' });
});
