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
    { name: 'home' }, { name: 'event', id: 'e' }, { name: 'layouts', mode: 'build' }, { name: 'layouts', mode: 'plan' }, { name: 'layouts', mode: 'review' },
    { name: 'editor', id: 'l' }, { name: 'editor', id: 'l', walk: true, from: 'plan' }, { name: 'editor', id: 'l', walk: true, review: true, from: 'review' },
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

test('Live has a Field tab for the live event layout, view only', () => {
  assert.deepEqual(modeTabs('live', { id: 'e', tournamentId: 't', layoutIds: ['l1', 'l2'] }).map((t) => t.key), ['now', 'track', 'field']);
  const field = modeTabs('live', { id: 'e', layoutIds: ['l1'] }).find((t) => t.key === 'field')!.screen;
  assert.deepEqual(field, { name: 'editor', id: 'l1', walk: true, review: true, live: true });
  // The same layout opened from Review stays in Review.
  assert.equal(placeOf({ name: 'editor', id: 'l1', walk: true, review: true, from: 'review' }, true), 'review');
});
