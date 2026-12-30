// A bunker's card counts each real game once, and one just scouted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Match } from './types.ts';

const { gamesOn } = await import('./combineSaved.ts');
const { saveMatch, saveTournament } = await import('./store.ts');
const { PRACTICE_ID } = await import('./liveGame.ts');

const game = (id: string, more: Partial<Match> = {}): Match => ({
  id, key: 't:a-b:fri', tournamentId: 't', teamA: 'a', teamB: 'b', label: 'Fri', pitA: 'left', timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1, staff: id, layoutId: 'l',
  points: [{ id: `${id}p`, sideA: 'left', lineupA: [], lineupB: [], events: [], winner: 'A', beats: [1, 0, 0], started: true, done: true }], ...more,
});

test('two scouts’ logs are one game, practice is none, and a new game counts right away', async () => {
  await saveTournament({ id: 't', name: 'T', teams: [], createdAt: 1, updatedAt: 1 });
  await saveMatch(game('ann'));
  await saveMatch(game('bo', { imported: true }));
  await saveMatch(game('pr', { tournamentId: PRACTICE_ID, key: 'pr' }));
  await saveMatch(game('far', { key: 'far', label: 'x', layoutId: 'other' }));
  assert.equal((await gamesOn('l')).length, 1);
  assert.equal(await gamesOn('l'), await gamesOn('l'));
  await saveMatch(game('new', { key: 't:a-c:sat', teamB: 'c', label: 'Sat' }));
  assert.equal((await gamesOn('l')).length, 2);
});
