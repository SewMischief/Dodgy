import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeLayout, leadEvent } from './pick.ts';
import { TEAM_DEFAULT } from '../lib/teamDefault.ts';

const ev = (id: string, status: 'setup' | 'live' | 'closed', start?: string, updatedAt = 0) => ({ id, status, start, updatedAt });

test('the first screen leads with the newest event, not the oldest (Dec 15 bug: it opened on World Cup 2021)', () => {
  const list = [ev('wc21', 'setup', '2021-11-11', 9), ev('tb26', 'setup', '2026-03-19', 1), ev('ls26', 'setup', '2026-09-17', 1), ev('wc25', 'closed', '2025-11-12')];
  assert.equal(leadEvent(list)?.id, 'ls26');
});

test('a live event wins, then the one picked last, and a closed pick is skipped', () => {
  const list = [ev('a', 'setup', '2026-01-01'), ev('b', 'live', '2020-01-01'), ev('c', 'closed', '2027-01-01')];
  assert.equal(leadEvent(list, 'a')?.id, 'b');
  const noLive = [ev('a', 'setup', '2026-01-01'), ev('d', 'setup', '2026-05-01'), ev('c', 'closed', '2027-01-01')];
  assert.equal(leadEvent(noLive, 'a')?.id, 'a');
  assert.equal(leadEvent(noLive, 'c')?.id, 'd');
});

test('only closed events: the newest closed one; none: nothing', () => {
  assert.equal(leadEvent([ev('x', 'closed', '2024-01-01'), ev('y', 'closed', '2025-01-01')])?.id, 'y');
  assert.equal(leadEvent([]), undefined);
});

// Goldy (Dec 26) took the Default layout picker off Home's menu, so Home follows the event picked with Switch.
// Dec 28: with a new tournament picked before its layout was out, Field opened World Cup 2026, and plans would land there.
test('Home shows the event’s layout, none while the event has none, and the default one only with no event', () => {
  const all = [{ id: TEAM_DEFAULT!, name: 'Default' }, { id: 'ls26', name: 'Lonestar field' }];
  assert.deepEqual(homeLayout({ name: 'Lonestar', layoutIds: ['ls26'] }, all), { field: 'ls26', name: 'Lonestar' });
  assert.deepEqual(homeLayout({ name: 'New', layoutIds: [] }, all), { field: undefined, name: 'New' });
  assert.deepEqual(homeLayout({ name: 'New', layoutIds: ['deleted'] }, all), { field: undefined, name: 'New' });
  assert.deepEqual(homeLayout(null, all), { field: TEAM_DEFAULT, name: 'Default' });
  assert.deepEqual(homeLayout(null, []), { field: undefined, name: undefined });
});
