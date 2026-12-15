import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modeTabs, placeOf, startMode, tabOf, type Screen } from './modes.ts';

test('the mode follows the event on a fresh start', () => {
  assert.equal(startMode([{ status: 'setup' }, { status: 'live' }]), 'live');
  assert.equal(startMode([{ status: 'closed' }, { status: 'setup' }]), 'prep');
  assert.equal(startMode([{ status: 'closed' }]), 'review');
  assert.equal(startMode([]), 'review');
});

test('every screen has exactly one home', () => {
  const screens: Screen[] = [
    { name: 'home' }, { name: 'event', id: 'e' }, { name: 'layouts' },
    { name: 'editor', id: 'l' }, { name: 'editor', id: 'l', walk: true }, { name: 'editor', id: 'l', walk: true, review: true },
    { name: 'rosters' }, { name: 'teams' }, { name: 'hometile' }, { name: 'track', title: 'Track' }, { name: 'track', start: { name: 'stats' }, title: 'Stats' },
    { name: 'archive' }, { name: 'library' }, { name: 'libhome' }, { name: 'sandbox', open: 'last' }, { name: 'rules' }, { name: 'profile' },
  ];
  for (const s of screens) {
    const place = placeOf(s, false);
    assert.ok(place, s.name);
    // A screen inside a mode lights one of that mode's tabs.
    if (place === 'prep' || place === 'live' || place === 'review') {
      const keys = modeTabs(place, null).map((t) => t.key);
      assert.ok(keys.includes(tabOf(s, false)!), `${JSON.stringify(s)} → ${place} / ${tabOf(s, false)}`);
    }
  }
});

test('Home is Live while an event is Live, and Prep otherwise', () => {
  assert.equal(placeOf({ name: 'home' }, true), 'live');
  assert.equal(placeOf({ name: 'home' }, false), 'prep');
  assert.deepEqual(modeTabs('live', { id: 'e', tournamentId: 't' }).map((t) => t.key), ['now', 'track']);
  assert.deepEqual(modeTabs('live', null).map((t) => t.key), ['track']);
});

test('each tab opens a screen that lives in its own mode', () => {
  for (const mode of ['prep', 'live', 'review'] as const) {
    // Home counts as Live only while an event is Live, so Live's tabs are checked with one Live.
    for (const t of modeTabs(mode, { id: 'e', layoutIds: ['l'] })) {
      assert.equal(placeOf(t.screen, mode === 'live'), mode, t.key);
      assert.equal(tabOf(t.screen, mode === 'live'), t.key, t.key);
    }
  }
});

test('Fields step 4: every field opens in Fields; only Live keeps its view of the live field', () => {
  assert.deepEqual(modeTabs('prep', null).map((t) => t.key), ['events', 'rosters', 'teams']);
  assert.deepEqual(modeTabs('live', { id: 'e', tournamentId: 't', layoutIds: ['l1'] }).map((t) => t.key), ['now', 'track']);
  assert.deepEqual(modeTabs('review', null).map((t) => t.key), ['games', 'stats', 'archive']);
  assert.equal(placeOf({ name: 'editor', id: 'l1', walk: true, review: true }, true), 'sandbox');
  assert.equal(placeOf({ name: 'editor', id: 'l1', walk: true, review: true, live: true }, true), 'live');
  assert.equal(tabOf({ name: 'editor', id: 'l1', walk: true, review: true, live: true }, true), 'now');
  assert.equal(tabOf({ name: 'layouts' }, false), 'events');
});
