// Taking a team, a player, or a tournament off: what goes with it, and what its scouted games keep.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Game, Match, Team, Tournament } from './types.ts';

const { clear, get } = await import('idb-keyval');
const { askTeam, withNames, withoutTeam } = await import('./takenOff.ts');
const { deleteMatch, deleteTournament, loadTournaments, saveMatch, saveTournament } = await import('./store.ts');
const { matchFile } = await import('./io.ts');
const { K_TEAMS, saveTeam } = await import('../library/store.ts');

beforeEach(() => clear());

const team = (id: string, name: string): Team => ({ id, name, players: [{ id: `${id}1`, number: '7', name: `${name} Seven` }] });
const game = (a: string, b: string, more: Partial<Game> = {}): Game => ({ round: 'Prelims', a, b, sa: 0, sb: 0, upcoming: true, ...more });
const cup = (games: Game[]): Tournament => ({
  id: 't', name: 'Cup', createdAt: 1, updatedAt: 1, games,
  teams: [team('us', 'Seattle Uprising'), team('heat', 'Heat'), team('xf', 'X-Factor')],
  brackets: [{ id: 'b', name: 'Bracket A', kind: 'prelim', teamIds: ['us', 'heat', 'xf'] }],
});

test('a team taken off takes its place in the brackets and its games on the schedule along', () => {
  const t = withoutTeam(cup([game('us', 'heat'), game('us', 'xf'), game('heat', 'xf', { sa: 5, sb: 2, upcoming: undefined })]), 'heat');
  assert.deepEqual(t.teams.map((x) => x.id), ['us', 'xf']);
  assert.deepEqual(t.brackets![0].teamIds, ['us', 'xf']);
  assert.deepEqual(t.games!.map((g) => [g.a, g.b]), [['us', 'xf']]);
});

test('before a team goes, the question says what goes with it and what stays', () => {
  const heat = team('heat', 'Heat');
  const played = { sa: 5, sb: 2, upcoming: undefined };
  const ask = (games: Game[], scouted: Array<Pick<Match, 'tournamentId' | 'teamA' | 'teamB'>> = []) => askTeam(cup(games), heat, scouted).replace('Remove “Heat” and its roster from Cup?', '').trim();
  assert.equal(askTeam(cup([]), { ...heat, name: '' }, []), 'Remove this team and its roster from Cup?');
  assert.equal(ask([game('us', 'xf')]), '');
  assert.equal(ask([game('us', 'heat')]), 'Its game on the schedule goes too.');
  assert.equal(ask([game('us', 'heat'), game('heat', 'xf', played)]), 'Its 2 games on the schedule go too, scores and all.');
  assert.equal(ask([game('us', 'heat')], [{ tournamentId: 't', teamA: 'us', teamB: 'heat' }]), 'Its game on the schedule goes too. Its scouted games stay in Stats.');
  assert.equal(ask([], [{ tournamentId: 't', teamA: 'us', teamB: 'xf' }, { tournamentId: 'other', teamA: 'us', teamB: 'heat' }]), '');
});

// ---- What scouted games keep (Goldy's rule: what was scouted stays true) ----------------------

const person = (id: string, name: string, number = '7') => ({ id, name, number });
/** Us with Ann, Bo, and Cy, and Heat with Dee. */
const roster = (more: Partial<Tournament> = {}): Tournament => ({
  id: 't', name: 'Cup', event: 'Cup', division: 'Pro X-Ball', layoutId: 'field', createdAt: 1, updatedAt: 1,
  teams: [
    { id: 'us', name: 'Seattle Uprising', ours: true, players: [person('ann', 'Ann Ash', '1'), { ...person('bo', 'Bo Birch', '2'), pid: 'P-bo', photo: 'data:x', notes: 'Quiet' }, person('cy', 'Cy Cole', '3')], coaches: ['Coach'] },
    { id: 'heat', name: 'Heat', players: [person('dee', 'Dee Dunn', '4')] },
  ],
  ...more,
});
/** Us against Heat: Ann and Bo played, and Bo was shot by Dee. */
const scouted = (id = 'm', more: Partial<Match> = {}): Match => ({
  id, key: `t:heat:us:${id}`, tournamentId: 't', teamA: 'us', teamB: 'heat', pitA: 'left', timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1,
  points: [{ id: 'p', sideA: 'left', lineupA: ['ann', 'bo'], lineupB: ['dee'], beats: [1, 0, 0], done: true, winner: 'B', events: [{ id: 'e', phase: 0, beat: 1, kind: 'out', team: 'A', player: 'bo', x: 1, y: 1, by: { team: 'B', player: 'dee' } }] }],
  ...more,
});
const without = (t: Tournament, ...ids: string[]): Tournament => ({ ...t, teams: t.teams.map((x) => ({ ...x, players: x.players.filter((p) => !ids.includes(p.id)) })) });
/** Everyone a game can name, as every screen reads them: "team: number name, …". */
const names = (tours: Tournament[]) => tours.flatMap((t) => t.teams.map((x) => `${x.name}: ${x.players.map((p) => `${p.number} ${p.name}`).join(', ')}`));
const toursOf = async (games: Match[]) => (await loadTournaments(true, true)).map((t) => withNames(t, games));
const shown = async (m = scouted()) => names(await toursOf([m]));

test('a player taken off a roster keeps their name in the games they were scouted in', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveTournament(without(roster(), 'bo'));
  assert.deepEqual(names(await loadTournaments()), ['Seattle Uprising: 1 Ann Ash, 3 Cy Cole', 'Heat: 4 Dee Dunn'], 'they are off the roster');
  assert.deepEqual(await shown(), ['Seattle Uprising: 1 Ann Ash, 3 Cy Cole, 2 Bo Birch', 'Heat: 4 Dee Dunn']);
  // Only who they were: not their photo or notes.
  assert.deepEqual((await loadTournaments())[0].past, [{ id: 'us', name: 'Seattle Uprising', ours: true, players: [{ ...person('bo', 'Bo Birch', '2'), pid: 'P-bo' }] }]);
});

test('and isn’t offered in a game they aren’t in', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveTournament(without(roster(), 'bo'));
  const next = scouted('next', { points: [] });
  assert.deepEqual(await shown(next), ['Seattle Uprising: 1 Ann Ash, 3 Cy Cole', 'Heat: 4 Dee Dunn']);
});

test('so does a team taken off, with everyone on it', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveTournament(withoutTeam(roster(), 'heat'));
  assert.deepEqual((await loadTournaments())[0].teams.map((x) => x.id), ['us']);
  assert.deepEqual(await shown(), ['Seattle Uprising: 1 Ann Ash, 2 Bo Birch, 3 Cy Cole', 'Heat: 4 Dee Dunn']);
});

test('a deleted tournament’s games keep its teams and players, until the last of them goes', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveMatch(scouted('m2'));
  await deleteTournament('t');
  assert.deepEqual(await loadTournaments(), [], 'it’s gone from every list');
  assert.deepEqual(await shown(), ['Seattle Uprising: 1 Ann Ash, 2 Bo Birch, 3 Cy Cole', 'Heat: 4 Dee Dunn']);
  assert.deepEqual((await toursOf([scouted()])).map((t) => [t.name, t.event, t.division, t.layoutId]), [['Cup', 'Cup', 'Pro X-Ball', 'field']]);
  await deleteMatch('m');
  assert.equal((await shown()).length, 2);
  await deleteMatch('m2');
  assert.deepEqual(await get('track:tournaments'), []);
});

test('a tournament nobody scouted leaves nothing behind', async () => {
  await saveTournament(roster());
  await saveTournament(without(roster(), 'bo'));
  assert.equal((await loadTournaments())[0].past, undefined);
  await deleteTournament('t');
  assert.deepEqual(await get('track:tournaments'), []);
  // Nor does one whose scouted games were all deleted first.
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveTournament(without(roster(), 'bo'));
  await deleteMatch('m');
  await deleteTournament('t');
  assert.deepEqual(await get('track:tournaments'), []);
});

test('put back, they’re there once, and a screen that didn’t know keeps the others', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveTournament(without(roster(), 'ann', 'bo'));
  // Saved from a screen opened before that, which knows nothing of who was kept.
  await saveTournament(without(roster(), 'bo'));
  assert.deepEqual(await shown(), ['Seattle Uprising: 1 Ann Ash, 3 Cy Cole, 2 Bo Birch', 'Heat: 4 Dee Dunn']);
  await saveTournament(roster());
  assert.equal((await loadTournaments())[0].past, undefined);
});

test('a tournament made again after it was deleted is one again', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await deleteTournament('t');
  await saveTournament(without(roster(), 'bo'));
  assert.equal((await loadTournaments()).length, 1);
  assert.deepEqual(await shown(), ['Seattle Uprising: 1 Ann Ash, 3 Cy Cole, 2 Bo Birch', 'Heat: 4 Dee Dunn']);
});

test('a log sent to another scout has everyone in it, with nothing about who was taken off', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveTournament(without(roster(), 'bo', 'cy'));
  const [t] = await loadTournaments();
  const f = matchFile(scouted(), t, []);
  assert.deepEqual(names([f.tournament]), ['Seattle Uprising: 1 Ann Ash, 2 Bo Birch', 'Heat: 4 Dee Dunn']);
  assert.equal(JSON.stringify(f).includes('past'), false);
});

test('a roster saved in the Library keeps who was scouted: the same person, and the ones it dropped', async () => {
  const { set } = await import('idb-keyval');
  const lib = { id: 'lib-us', key: 'seattle uprising', name: 'Seattle Uprising', ours: true, updatedAt: 1, players: [person('L1', 'Ann Ash', '11'), { ...person('L2', 'Bo Birch', '2'), pid: 'P-bo' }, person('L4', 'Eve Elm', '5')] };
  await set(K_TEAMS, [lib]);
  await (await import('../events/store.ts')).saveEvent({ id: 'ev', name: 'Cup', status: 'setup', createdAt: 1, updatedAt: 1, layoutIds: [], checklist: [], tournamentId: 't' });
  const t = roster();
  await saveTournament({ ...t, teams: t.teams.map((x) => (x.id === 'us' ? { ...x, lib: 'lib-us' } : x)) });
  await saveMatch(scouted('m', { points: [{ ...scouted().points[0], lineupA: ['ann', 'bo', 'cy'] }] }));
  await saveTeam(lib);
  const [now] = await loadTournaments();
  assert.deepEqual(now.teams.find((x) => x.id === 'us')!.players.map((p) => [p.id, p.pid, p.number, p.name]), [['ann', 'L1', '11', 'Ann Ash'], ['bo', 'P-bo', '2', 'Bo Birch'], ['L4', 'L4', '5', 'Eve Elm']]);
  assert.deepEqual((await toursOf([scouted('m', { points: [{ ...scouted().points[0], lineupA: ['ann', 'bo', 'cy'] }] })]))[0].teams.find((x) => x.id === 'us')!.players.map((p) => p.name), ['Ann Ash', 'Bo Birch', 'Eve Elm', 'Cy Cole']);
});
