import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import { CURRENT_EVENT, homeLayout, isOver, leadEvent, localDay, pickEvent } from './pick.ts';
import { TEAM_DEFAULT } from '../lib/teamDefault.ts';

const ev = (id: string, status: 'setup' | 'live' | 'closed', start?: string, updatedAt = 0, end?: string) => ({ id, status, start, end, updatedAt });
beforeEach(() => localStorage.clear());

test('the first screen leads with the newest event, not the oldest (Dec 15 bug: it opened on World Cup 2021)', () => {
  const list = [ev('a', 'setup', '2026-03-19', 9), ev('b', 'setup', '2026-04-30', 1), ev('c', 'setup', '2026-09-17', 1), ev('wc25', 'closed', '2025-11-12')];
  assert.equal(leadEvent(list, '2026-01-01')?.id, 'c');
});

test('a live event wins, then the one picked last, and a closed pick is skipped', () => {
  const list = [ev('a', 'setup', '2026-01-01'), ev('b', 'live', '2020-01-01'), ev('c', 'closed', '2027-01-01')];
  localStorage.setItem(CURRENT_EVENT, 'a');
  assert.equal(leadEvent(list, '2025-12-01')?.id, 'b');
  const noLive = [ev('a', 'setup', '2026-01-01'), ev('d', 'setup', '2026-05-01'), ev('c', 'closed', '2027-01-01')];
  assert.equal(leadEvent(noLive, '2025-12-01')?.id, 'a');
  localStorage.setItem(CURRENT_EVENT, 'c');
  assert.equal(leadEvent(noLive, '2025-12-01')?.id, 'd');
});

// Dec 29: World Cup 2026 ended on Nov 15, and a new device still said it was next up.
test('an event leads through its last day, and not after it', () => {
  const list = [ev('open', 'setup', '2026-03-19', 0, '2026-03-22'), ev('cup', 'setup', '2026-11-11', 0, '2026-11-15')];
  assert.equal(leadEvent(list, '2026-11-15')?.id, 'cup');
  assert.equal(leadEvent(list, '2026-11-16'), undefined);
  assert.equal(leadEvent([ev('one day', 'setup', '2026-11-11')], '2026-11-11')?.id, 'one day');
  assert.equal(leadEvent([ev('one day', 'setup', '2026-11-11')], '2026-11-12'), undefined);
  assert.equal(leadEvent([ev('mixed up', 'setup', '2026-11-15', 0, '2026-11-11')], '2026-11-14')?.id, 'mixed up');
  assert.equal(leadEvent([...list, ev('no dates', 'setup')], '2026-11-16')?.id, 'no dates');
  assert.equal(leadEvent([ev('cup', 'live', '2026-11-11', 0, '2026-11-15')], '2026-11-16')?.id, 'cup', 'a Live one stays until someone closes it');
});

test('one picked before it ended stops too, and one picked after it ended opens until another is picked', () => {
  const [cup, next] = [ev('cup', 'setup', '2026-11-11', 0, '2026-11-15'), ev('next', 'setup', '2027-02-05')];
  pickEvent(cup, '2026-11-01');
  assert.equal(leadEvent([cup, next], '2026-11-15')?.id, 'cup');
  assert.equal(leadEvent([cup, next], '2026-11-16')?.id, 'next');
  pickEvent(cup, '2026-12-29');
  assert.equal(leadEvent([cup, next], '2026-12-30')?.id, 'cup');
  pickEvent(next, '2026-12-30');
  assert.equal(leadEvent([cup, next], '2026-12-30')?.id, 'next');
  // Picked while closed, then reopened.
  pickEvent({ ...cup, status: 'closed' }, '2026-12-30');
  assert.equal(leadEvent([{ ...cup, status: 'closed' }, next], '2026-12-30')?.id, 'next');
  assert.equal(leadEvent([cup, next], '2026-12-30')?.id, 'cup');
});

test('only finished and closed events, or none: nothing leads', () => {
  assert.equal(leadEvent([ev('x', 'closed', '2024-01-01'), ev('y', 'closed', '2027-01-01'), ev('z', 'setup', '2025-01-01')], '2026-01-01'), undefined);
  assert.equal(leadEvent([], '2026-01-01'), undefined);
});

test('the day is this device’s own', () => {
  const tz = process.env.TZ;
  process.env.TZ = 'America/Los_Angeles';
  assert.equal(localDay(new Date('2026-11-16T07:59:00Z')), '2026-11-15');
  assert.equal(localDay(new Date('2026-11-16T08:00:00Z')), '2026-11-16');
  if (tz === undefined) delete process.env.TZ;
  else process.env.TZ = tz;
  assert.deepEqual([isOver(ev('a', 'setup', '2000-01-01')), isOver(ev('b', 'setup', '2999-01-01'))], [true, false]);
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
