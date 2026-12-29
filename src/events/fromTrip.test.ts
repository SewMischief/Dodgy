// Bringing a trip from the team's app into an event here, on a pretend device.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { LibraryTeam } from '../library/types.ts';
import type { Team } from '../track/types.ts';
import type { TeamTrip } from './teamTrip.ts';

const { clear, set } = await import('idb-keyval');
const { blankEvent, deleteEvent, ensureTournament, loadAllEvents, loadEvent, saveEvent } = await import('./store.ts');
const { K_TEAMS } = await import('../library/store.ts');
const { loadTournaments, saveTournament } = await import('../track/store.ts');
const { eventFromTrip, intoEvent, teamsHere } = await import('./fromTrip.ts');
const { infoOf, mix, tripInfo } = await import('./teamTrip.ts');

const libTeam = (id: string, name: string, division: string, players = 0): LibraryTeam => ({ id, key: name.toLowerCase(), name, division, players: Array.from({ length: players }, (_, i) => ({ id: `${id}-${i}`, name: `P${i}`, number: String(i) })), updatedAt: 1 }) as LibraryTeam;
const PRO = 'Pro X-Ball', SEMI = 'Semi-Pro X-Ball';
const TRIP: TeamTrip = { id: 't1', version: 4, by: 'Goldy', name: 'Test Open', place: 'Tampa, FL', start: '2027-06-01', end: '2027-06-03', teams: ['Seattle Uprising', 'Heat', 'Twins', 'Nobody Yet'] };

const newDevice = async () => {
  await clear();
  await set(K_TEAMS, [libTeam('su', 'Seattle Uprising', PRO, 5), libTeam('heat', 'Heat', PRO, 3), libTeam('tw1', 'Twins', PRO, 4), libTeam('tw2', 'Twins', SEMI)]);
};
beforeEach(newDevice);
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

// A game is known by its tournament's and teams' ids (track/keys.ts), and so is a watcher's copy of it.
test('everyone who starts from the same trip gets the same ids', async () => {
  const ids = async (e?: { tournamentId?: string }) => { const t = await tourOf(e?.tournamentId); return [t.id, ...t.teams.map((x) => x.id)]; };
  const mine = await ids(await eventFromTrip(TRIP));
  await newDevice();
  await set(K_TEAMS, []);
  const theirs = await eventFromTrip({ ...TRIP, version: 5, name: 'Test Open Finals', teams: [...TRIP.teams].reverse() });
  assert.deepEqual((await ids(theirs)).sort(), mine.sort());
  assert.equal(new Set(mine).size, 5);

  // A team added to the trip later, too, even in a tournament someone typed in before.
  const more = { ...TRIP, version: 6, teams: [...TRIP.teams, 'Late Entry'] };
  const late = async (e: { tournamentId?: string }) => (await tourOf(e.tournamentId)).teams.find((t) => t.name === 'Late Entry')!.id;
  const here = await late((await intoEvent(theirs.id, infoOf(more), more))!);
  await newDevice();
  const typed = await ensureTournament({ ...blankEvent(), name: 'Test Open 2027' });
  assert.equal(await late((await intoEvent(typed.id, infoOf(more), more))!), here);
});

test('a trip that has an event here opens that one, and nothing in it changes', async () => {
  const trip = { id: 'open', version: 1, by: '', name: 'Test Open', place: 'Tampa', start: '2027-06-01', end: '', teams: [] };
  const first = await eventFromTrip(trip);
  await saveEvent({ ...first, status: 'closed', notes: 'ours' });
  const again = await eventFromTrip({ ...trip, version: 2, place: 'Miami' });
  assert.deepEqual([again.id, again.status, again.notes, again.place], [first.id, 'closed', 'ours', 'Tampa']);
  assert.equal((await loadAllEvents()).length, 1);
});

test('an id is never used twice: not for a renamed team, and not for a tournament another event has', async () => {
  const e = await eventFromTrip(TRIP);
  const tour = await tourOf(e.tournamentId);
  await saveTournament({ ...tour, teams: tour.teams.map((t) => (t.name === 'Heat' ? { ...t, name: 'Renamed' } : t)) });
  await intoEvent(e.id, { ...infoOf(TRIP), teams: [...TRIP.teams, 'Renamed'] }, TRIP);
  const { teams } = await tourOf(e.tournamentId);
  assert.deepEqual(names(teams), ['Seattle Uprising', 'Renamed', 'Twins', 'Nobody Yet', 'Heat']);
  assert.equal(new Set(teams.map((t) => t.id)).size, 5);
  // That event became another trip, and kept its tournament.
  await saveEvent({ ...(await loadEvent(e.id))!, teamTrip: { id: 'another', version: 1 } });
  const again = await eventFromTrip({ ...TRIP, teams: ['Only One'] });
  assert.notEqual(again.tournamentId, e.tournamentId);
  assert.equal((await tourOf(e.tournamentId)).teams.length, 5);
});

test('an event deleted and made again finds its tournament again, with everything in it', async () => {
  const e = await eventFromTrip(TRIP);
  const tour = await tourOf(e.tournamentId);
  await saveTournament({ ...tour, name: 'Renamed since', games: [{ a: tour.teams[0].id, b: tour.teams[1].id, sa: 1, sb: 0 }] });
  await deleteEvent(e.id);
  const next = await eventFromTrip(TRIP);
  assert.equal(next.tournamentId, tour.id);
  assert.equal((await tourOf(tour.id)).games!.length, 1);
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
  const { stays } = await teamsHere(next);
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
