// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropOldFields } from './oldFields.ts';
import type { Tournament } from './types.ts';

const tour = (players: object[]) => ({ id: 't', name: 'T', teams: [{ id: 'a', name: 'A', players }], createdAt: 0, updatedAt: 0 }) as unknown as Tournament;

test('players saved with a shooting hand by older versions still load, without it', () => {
  const t = dropOldFields(tour([{ id: '1', number: '7', name: 'Nick Last', position: 'Snake', hand: 'L' }, { id: '2', number: '', name: 'B' }]));
  assert.deepEqual(t.teams[0].players, [{ id: '1', number: '7', name: 'Nick Last', position: 'Snake' }, { id: '2', number: '', name: 'B' }]);
});

test('a tournament with no old fields comes back unchanged', () => {
  const t = tour([{ id: '1', number: '7', name: 'A' }]);
  assert.equal(dropOldFields(t), t);
});
