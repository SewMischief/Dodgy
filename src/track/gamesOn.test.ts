// A bunker's card counts each real game once, and one just scouted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Match, Tournament } from './types.ts';

const { gamesOn } = await import('./combineSaved.ts');
const { deleteTournament, saveMatch, saveTournament } = await import('./store.ts');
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

test('its teams and players keep their names after they’re taken off, or the whole tournament is', async () => {
  const heat = { id: 'b', name: 'Heat', players: [{ id: 'dee', number: '4', name: 'Dee' }] };
  const t: Tournament = { id: 'n', name: 'N', teams: [{ id: 'a', name: 'Ours', players: [] }, heat], createdAt: 1, updatedAt: 1 };
  const m = game('n1', { key: 'n:a-b:fri', tournamentId: 'n', layoutId: 'n' });
  await saveTournament(t);
  await saveMatch({ ...m, points: [{ ...m.points[0], lineupB: ['dee'] }] });
  const names = async () => (await gamesOn('n')).flatMap((g) => g.tour?.teams.map((x) => [x.name, ...x.players.map((p) => p.name)].join(': ')));
  await saveTournament({ ...t, teams: [t.teams[0]] });
  assert.deepEqual(await names(), ['Ours', 'Heat: Dee']);
  await deleteTournament('n');
  assert.deepEqual(await names(), ['Ours', 'Heat: Dee']);
});
