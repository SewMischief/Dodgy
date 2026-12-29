// What Scout leads with, on a pretend device.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { DodgyEvent } from '../events/types.ts';

const { clear } = await import('idb-keyval');
const { blankEvent, loadEvent, saveEvent } = await import('../events/store.ts');
const { homeEvent, homeField } = await import('../events/homeEvent.ts');
const { pickEvent } = await import('../events/pick.ts');
const { scoutNow } = await import('./scoutNow.ts');
const { saveLayout } = await import('../lib/store.ts');
const { TEAM_DEFAULT } = await import('../lib/teamDefault.ts');

const event = async (id: string, more: Partial<DodgyEvent>) => saveEvent({ ...blankEvent(), id, name: id, ...more });
beforeEach(async () => {
  await clear();
  localStorage.clear();
});

test('a finished event leads neither Scout nor Home, and Home keeps the default layout', async () => {
  await saveLayout({ id: TEAM_DEFAULT!, name: 'Default', bunkers: [], zones: [], lines: [], createdAt: 1, updatedAt: 1 } as never);
  await event('Old Open', { start: '2020-01-01', end: '2020-01-04', tournamentId: 'old', layoutIds: ['its own'] });
  await event('Closed Open', { status: 'closed', tournamentId: 'closed' });
  assert.deepEqual(await scoutNow(), { ev: undefined, tour: undefined, done: ['old', 'closed'] });
  assert.deepEqual(await homeEvent(), { ev: null, live: false });
  assert.deepEqual((({ ev, field, name }) => ({ ev, field, name }))(await homeField()), { ev: null, field: TEAM_DEFAULT, name: 'Default' });
});

test('picked on purpose, a finished one leads both again', async () => {
  await event('Old Open', { start: '2020-01-01', tournamentId: 'old' });
  await event('Next Open', { start: '2999-01-01', tournamentId: 'next' });
  assert.deepEqual([(await scoutNow()).tour, (await homeEvent()).ev?.name], ['next', 'Next Open']);
  pickEvent((await loadEvent('Old Open'))!);
  assert.deepEqual([(await scoutNow()).tour, (await homeEvent()).ev?.name], ['old', 'Old Open']);
});

test('an event with no teams yet is named, and no old tournament stands in for it', async () => {
  await event('Old Open', { start: '2020-01-01', tournamentId: 'old' });
  await event('Next Open', {});
  const now = await scoutNow();
  assert.deepEqual([now.ev?.name, now.tour, now.done], ['Next Open', undefined, ['old']]);
});
