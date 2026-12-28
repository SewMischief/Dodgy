import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { clear, set } = await import('idb-keyval');
const { loadTournaments } = await import('./store.ts');

const tour = (id: string, layoutId?: string) => ({ id, name: id, layoutId, teams: [{ id: 'u', name: 'Uprising', players: [] }], createdAt: 1, updatedAt: 1 });
const event = async (tournamentId: string, layoutIds: string[]) => {
  await set('events:index', [{ id: 'e', name: 'E', status: 'setup', updatedAt: 1, layouts: layoutIds.length }]);
  await set('event:e', { id: 'e', name: 'E', status: 'setup', createdAt: 1, updatedAt: 1, layoutIds, checklist: [], tournamentId });
};
beforeEach(() => clear());

// Found by the check of PR 318: teams first, layout later, and Scout stayed on World Cup 2026.
test('a tournament whose event got its layout later uses that layout, teams untouched', async () => {
  await set('track:tournaments', [tour('new'), tour('own', 'wc26'), tour('loose')]);
  await event('new', []);
  assert.equal((await loadTournaments()).find((t) => t.id === 'new')?.layoutId, undefined);
  await event('new', ['main', 'second']);
  const by = Object.fromEntries((await loadTournaments()).map((t) => [t.id, t]));
  assert.equal(by.new.layoutId, 'main');
  assert.equal(by.new.teams.length, 1);
  assert.equal(by.own.layoutId, 'wc26');
  assert.equal(by.loose.layoutId, undefined);
});

test('a tournament with its own layout keeps it, whatever its event has', async () => {
  await set('track:tournaments', [tour('own', 'wc26')]);
  await event('own', ['main']);
  assert.equal((await loadTournaments())[0].layoutId, 'wc26');
});
