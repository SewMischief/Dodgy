// Teams that arrive as just a name (from a trip in the team's app) and the Library's rosters.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Team, Tournament } from '../track/types.ts';
import type { LibraryTeam } from './types.ts';

const { clear, set } = await import('idb-keyval');
const { MAX_TEAMS, eitherOf, fromLibrary, teamFromName, withTeams } = await import('./roster.ts');
const { K_TEAMS, saveTeam } = await import('./store.ts');
const { blankEvent, saveEvent } = await import('../events/store.ts');
const { loadTournaments, saveTournament } = await import('../track/store.ts');

const lib = (id: string, name: string, division?: string, players = 0): LibraryTeam => ({ id, key: name.toLowerCase(), name, division, players: Array.from({ length: players }, (_, i) => ({ id: `${id}-${i}`, name: `P${i}`, number: String(i) })), updatedAt: 1 }) as LibraryTeam;
const [HEAT, PRO, SEMI] = [lib('heat', 'Heat', undefined, 3), lib('tw1', 'Twins', 'Pro X-Ball', 4), lib('tw2', 'Twins', 'Semi-Pro X-Ball')];
const LIBRARY = [HEAT, PRO, SEMI];
const tour = (teams: Team[]): Tournament => ({ id: 't', name: 'Test Open 2027', division: 'Pro X-Ball', teams, createdAt: 1, updatedAt: 1 }) as Tournament;

test('a name brings a roster only when one Library team has it', () => {
  const heat = teamFromName('HEAT ', LIBRARY);
  assert.deepEqual([heat.lib, heat.name, heat.players.length], ['heat', 'Heat', 3]);
  for (const name of ['Twins', 'Nobody Yet']) {
    const t = teamFromName(name, LIBRARY);
    assert.deepEqual([t.lib, t.name, t.players], [undefined, name, []]);
  }
  assert.ok(teamFromName('Seattle Uprising', []).ours);
});

test('a team that could be either of two is asked about until it’s linked or has a roster', () => {
  const [twins, heat] = [teamFromName('Twins', LIBRARY), teamFromName('Nobody Yet', LIBRARY)];
  assert.deepEqual(eitherOf(tour([twins, heat]), LIBRARY), ['Twins']);
  assert.deepEqual(eitherOf(tour([{ ...twins, lib: 'tw2' }]), LIBRARY), []);
  assert.deepEqual(eitherOf(tour([{ ...twins, players: PRO.players }]), LIBRARY), []);
});

test('only one team is ours, and a tournament never gets more teams than fit', () => {
  const t = withTeams(tour([{ id: 'a', name: 'Old', ours: true, players: [] }]), [teamFromName('Seattle Uprising', [])]);
  assert.deepEqual(t.teams.map((x) => !!x.ours), [false, true]);
  assert.equal(withTeams(t, Array.from({ length: 200 }, (_, i) => teamFromName(`T${i}`, []))).teams.length, MAX_TEAMS);
});

// ---- A Library team's new roster reaches the open events ---------------------------------------

beforeEach(async () => {
  await clear();
  await set(K_TEAMS, LIBRARY);
  await saveEvent({ ...blankEvent(), name: 'Test Open 2027', tournamentId: 't' });
});
const more = (t: LibraryTeam) => ({ ...t, players: [...t.players, { id: 'new', name: 'New', number: '99' }] }) as LibraryTeam;
const after = async (team: Team, save: LibraryTeam) => {
  await saveTournament(tour([team]));
  await saveTeam(save);
  const t = (await loadTournaments())[0].teams[0];
  return [t.lib, t.players.length];
};

test('a roster change reaches the team by its link, or by name when it has none', async () => {
  assert.deepEqual(await after(fromLibrary(HEAT), more(HEAT)), ['heat', 4]);
  assert.deepEqual(await after({ id: 'x', name: 'Heat', players: [] }, more(HEAT)), ['heat', 4]);
});

test('a team linked to its Semi-Pro one isn’t given the Pro one’s roster, and the other way around', async () => {
  assert.deepEqual(await after(fromLibrary(SEMI), more(PRO)), ['tw2', 0]);
  assert.deepEqual(await after(fromLibrary(SEMI), more(SEMI)), ['tw2', 1]);
  assert.deepEqual(await after(fromLibrary(PRO), more(SEMI)), ['tw1', 4]);
});

test('while it could be either of two, a roster change in the Library doesn’t pick one', async () => {
  assert.deepEqual(await after({ id: 'x', name: 'Twins', players: [] }, more(PRO)), [undefined, 0]);
});

test('a link to a Library team that’s gone goes by name again', async () => {
  assert.deepEqual(await after({ ...fromLibrary(HEAT), lib: 'old' }, more(HEAT)), ['heat', 4]);
});
