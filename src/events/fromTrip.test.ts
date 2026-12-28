// Bringing a trip from the team's app into an event here, on a pretend device.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { LibraryTeam } from '../library/types.ts';
import type { Team } from '../track/types.ts';
import type { TeamTrip } from './teamTrip.ts';

const { clear, set } = await import('idb-keyval');
const { blankEvent, ensureTournament, loadEvent, saveEvent } = await import('./store.ts');
const { K_TEAMS } = await import('../library/store.ts');
const { loadTournaments, saveTournament } = await import('../track/store.ts');
const { eventFromTrip, intoEvent, staysHere } = await import('./fromTrip.ts');
const { infoOf, mix, tripInfo } = await import('./teamTrip.ts');

const libTeam = (id: string, name: string, division: string, players = 0): LibraryTeam => ({ id, key: name.toLowerCase(), name, division, players: Array.from({ length: players }, (_, i) => ({ id: `${id}-${i}`, name: `P${i}`, number: String(i) })), updatedAt: 1 }) as LibraryTeam;
const PRO = 'Pro X-Ball', SEMI = 'Semi-Pro X-Ball';
const TRIP: TeamTrip = { id: 't1', version: 4, by: 'Goldy', name: 'Test Open', place: 'Tampa, FL', start: '2027-06-01', end: '2027-06-03', teams: ['Seattle Uprising', 'Heat', 'Twins', 'Nobody Yet'] };

beforeEach(async () => {
  await clear();
  await set(K_TEAMS, [libTeam('su', 'Seattle Uprising', PRO, 5), libTeam('heat', 'Heat', PRO, 3), libTeam('tw1', 'Twins', PRO, 4), libTeam('tw2', 'Twins', SEMI)]);
});
const tourOf = async (tournamentId?: string) => (await loadTournaments()).find((t) => t.id === tournamentId)!;
const names = (teams: Team[]) => teams.map((t) => t.name);

test('an event made from a trip has its name with the year, place, dates, and teams', async () => {
  const e = await eventFromTrip(TRIP);
  assert.deepEqual([e.name, e.place, e.start, e.end], ['Test Open 2027', 'Tampa, FL', '2027-06-01', '2027-06-03']);
  assert.deepEqual([e.teamTrip?.id, e.teamTrip?.version], ['t1', 4]);
  assert.deepEqual(await loadEvent(e.id), e);
  const tour = await tourOf(e.tournamentId);
  assert.equal(tour.name, 'Test Open 2027');
  assert.deepEqual(names(tour.teams), TRIP.teams);
});

test('what was typed before picking the trip stays where the trip has nothing', async () => {
  const e = await eventFromTrip({ ...TRIP, place: '' }, { ...blankEvent(), name: 'Typed', place: 'Old Town', start: '2027-01-01', notes: 'ours' });
  assert.deepEqual([e.name, e.place, e.start, e.notes], ['Test Open 2027', 'Old Town', '2027-06-01', 'ours']);
});

test('its teams bring their Library rosters, and one whose name is there twice, or not at all, gets none', async () => {
  const { teams } = await tourOf((await eventFromTrip(TRIP)).tournamentId);
  assert.deepEqual(teams.map((t) => [t.lib, t.players.length]), [['su', 5], ['heat', 3], [undefined, 0], [undefined, 0]]);
  assert.deepEqual(teams.map((t) => !!t.ours), [true, false, false, false]);
});

test('right after, the event and the trip have the same, so there’s nothing to send', async () => {
  const e = await eventFromTrip(TRIP);
  const { info, clash } = mix(tripInfo(e, (await tourOf(e.tournamentId)).teams), TRIP, e.teamTrip!.was);
  assert.deepEqual([info, clash], [infoOf(TRIP), []]);
});

test('an event keeps its own name, layouts, and to-dos, and its tournament follows a new name', async () => {
  let e = { ...blankEvent(), name: 'Test Open 2027', notes: 'ours' };
  await saveEvent(e);
  e = await ensureTournament(e);
  let next = (await intoEvent(e.id, infoOf(TRIP), TRIP))!;
  assert.deepEqual([next.name, next.notes, next.tournamentId, next.checklist], ['Test Open 2027', 'ours', e.tournamentId, e.checklist]);
  next = (await intoEvent(e.id, { ...infoOf(TRIP), name: 'Fake City 2027' }, { ...TRIP, name: 'Fake City 2027', version: 5 }))!;
  assert.equal(next.name, 'Fake City 2027');
  assert.equal((await tourOf(e.tournamentId)).name, 'Fake City 2027');
});

test('a team that dropped out leaves, unless it’s ours or something here uses it', async () => {
  const e = await eventFromTrip(TRIP);
  const tour = await tourOf(e.tournamentId);
  const [us, heat] = tour.teams;
  await saveTournament({ ...tour, games: [{ a: us.id, b: heat.id, sa: 0, sb: 0, upcoming: true }] });
  const now = { ...TRIP, version: 5, teams: ['Nobody Yet'] };
  const next = (await intoEvent(e.id, infoOf(now), now))!;
  const { teams } = await tourOf(e.tournamentId);
  assert.deepEqual(names(teams), ['Seattle Uprising', 'Heat', 'Nobody Yet']);
  const stays = await staysHere(await tourOf(e.tournamentId));
  assert.deepEqual(names(teams).filter(stays), ['Seattle Uprising', 'Heat']);
  // It stays here, and isn't sent back to the team that took it off.
  assert.deepEqual(mix(tripInfo(next, teams), now, next.teamTrip!.was).info.teams, ['Nobody Yet']);
});

test('a team only this event has isn’t taken for one the trip dropped, when it couldn’t be sent', async () => {
  const e = await eventFromTrip(TRIP);
  const tour = await tourOf(e.tournamentId);
  await saveTournament({ ...tour, teams: [...tour.teams, { id: 'x', name: 'Mine Only', players: [] }] });
  const next = (await intoEvent(e.id, { ...infoOf(TRIP), teams: [...TRIP.teams, 'Mine Only'] }, TRIP))!;
  const { teams } = await tourOf(e.tournamentId);
  assert.deepEqual(mix(tripInfo(next, teams), TRIP, next.teamTrip!.was).info.teams, [...TRIP.teams, 'Mine Only']);
});

test('a team already here keeps its own roster', async () => {
  const e = await ensureTournament({ ...blankEvent(), name: 'Test Open 2027' });
  await saveEvent(e);
  await saveTournament({ ...(await tourOf(e.tournamentId)), teams: [{ id: 'mine', name: 'HEAT', players: [{ id: 'a', name: 'As typed', number: '9' }] }] });
  await intoEvent(e.id, infoOf(TRIP), TRIP);
  const { teams } = await tourOf(e.tournamentId);
  assert.deepEqual(names(teams), ['HEAT', 'Seattle Uprising', 'Twins', 'Nobody Yet']);
  assert.deepEqual([teams[0].id, teams[0].players.length], ['mine', 1]);
});
