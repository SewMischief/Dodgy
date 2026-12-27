import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { clear, set } = await import('idb-keyval');
const { importAny } = await import('./io.ts');
const { importPack, loadPack } = await import('../archive/store.ts');
const { listMatches, loadTournaments } = await import('./store.ts');
const { playerScout, teamDirectory } = await import('./teams.ts');
const { codeToLayout, layoutToCode } = await import('../lib/share.ts');

beforeEach(() => clear());

const players = (k: string) => [1, 2, 3, 4, 5].map((n) => ({ id: k + n, name: `${k} ${n}`, number: String(n) }));
const tour = { id: 't1', name: 'Cup', createdAt: 1, updatedAt: 1, teams: [{ id: 'A', name: 'Reds', players: players('a') }, { id: 'B', name: 'Blues', players: players('b') }] };
const { teams: _teams, ...noTeams } = tour;
const point = (n: number) => ({ id: 'p' + n, sideA: 'left', lineupA: players('a').map((p) => p.id), lineupB: players('b').map((p) => p.id), events: [], beats: [1, 0, 0], started: true, done: true, winner: 'A', watch: [{ from: 1 }] });
const match = (id: string) => ({ id, key: id, tournamentId: 't1', teamA: 'A', teamB: 'B', pitA: 'left', points: [1, 2, 3].map(point), timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1 });

test('a damaged tournament or match file is refused and adds nothing', async () => {
  for (const file of [
    { dodgy: 'tournament', v: 1, tournament: noTeams },
    { dodgy: 'tournament', v: 1 },
    { dodgy: 'match', v: 1, tournament: noTeams, match: match('m1') },
    { dodgy: 'match', v: 1, tournament: tour, match: { ...match('m1'), points: undefined } },
  ]) await assert.rejects(importAny(JSON.stringify(file)), /damaged/);
  assert.deepEqual(await loadTournaments(), []);
  assert.deepEqual(await listMatches(), []);
});

test('the good parts of a file still come in, and broken players are left out', async () => {
  const odd = { ...tour, teams: [{ ...tour.teams[0], players: null }, tour.teams[1], null] };
  const said = await importAny(JSON.stringify({ dodgy: 'bundle', v: 1, items: [{ dodgy: 'tournament', v: 1, tournament: noTeams }, { dodgy: 'match', v: 1, tournament: odd, match: match('m1') }] }));
  assert.equal(said, 'Added 1 match, 1 damaged and left out');
  assert.deepEqual((await loadTournaments())[0].teams.map((t) => t.players.length), [0, 5]);
});

test('an archive file with a damaged tournament comes in without it', async () => {
  const event = { id: 'e1', name: 'Cup 2026', status: 'closed', createdAt: 1, updatedAt: 1, layoutIds: [], checklist: [] };
  await importPack(JSON.stringify({ dodgyArchive: 1, packedAt: 1, event, layouts: [], breakouts: {}, tournament: noTeams, matches: [match('m1'), {}] }));
  const p = (await loadPack('e1'))!;
  assert.deepEqual([p.tournament, p.matches.length], [undefined, 1]);
});

test('a damaged tournament already on the device no longer crashes the lists', async () => {
  await set('track:tournaments', [noTeams, { ...tour, id: 't2' }]);
  assert.deepEqual((await loadTournaments()).map((t) => t.teams.length).sort(), [0, 2]);
});

test('a player seen in enough games has them counted on their team page, so percents show', async () => {
  const dir = teamDirectory([tour] as never, [match('m1'), match('m2')] as never);
  const row = playerScout(dir.find((e) => e.name === 'Reds')!, 'a 1').row!;
  assert.deepEqual([row.games, row.played], [2, 6]);
});

test('a shared layout keeps an upside-down wedge upside down', () => {
  const wedge = { id: 'w', typeId: 'giantwedge', x: 75, y: 60, rot: 0, orientation: 'lying' as const, over: true };
  const l = { id: 'x', name: 'Cup', createdAt: 1, updatedAt: 1, bunkers: [wedge], zones: [] };
  assert.equal(codeToLayout(layoutToCode(l)).bunkers[0].over, true);
});
