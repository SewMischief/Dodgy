// The team's default tournament on a pretend device, with a pretend answer from the team's app.
import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Layout } from '../lib/types.ts';
import type { Match, Tournament } from '../track/types.ts';
import type { DodgyEvent } from './types.ts';
import type { TeamTrip } from './teamTrip.ts';

const { clear, set } = await import('idb-keyval');
const { TEAM_DEFAULT } = await import('../lib/teamDefault.ts');
const { loadTournaments, saveMatch, saveTournament } = await import('../track/store.ts');
const { deleteLayout, listLayouts, loadLayout, saveLayout } = await import('../lib/store.ts');
const { homeEvent, homeField } = await import('./homeEvent.ts');
const { CURRENT_EVENT, pickEvent } = await import('./pick.ts');
const { blankEvent, deleteEvent, listEvents, loadAllEvents, saveEvent } = await import('./store.ts');
const { eventFromTrip, teamsHere } = await import('./fromTrip.ts');
const { compare } = await import('./teamTrip.ts');
const { teamPick } = await import('./teamPick.ts');
const { askTeam, followTeam, makeDefault, setDefault } = await import('./teamTournament.ts');

/** Its days are fixed ones, so today is too. */
mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-29T12:00:00') });
const trip = (id: string, more: Partial<TeamTrip> = {}): TeamTrip => ({ id, version: 1, by: 'Goldy', name: 'Test Open', place: 'Test City', start: '2027-06-01', end: '2027-06-03', teams: ['Seattle Uprising', 'Heat'], ...more });
/** The team's app. */
let team: { default?: string; canSend: boolean; trips: TeamTrip[]; status: number; saved: string[] };
globalThis.fetch = async (url, init) => {
  if (team.status !== 200) return Response.json({ error: 'No.' }, { status: team.status });
  if (!String(url).endsWith('/api/default-trip')) return Response.json({ canSend: team.canSend, trips: team.trips, default: team.default });
  const { trip: id } = JSON.parse(String(init?.body)) as { trip: string };
  team.saved.push(id);
  if (id && !team.trips.some((t) => t.id === id)) return Response.json({ error: 'No such trip.' }, { status: 404 });
  return Response.json({ default: (team.default = id) });
};

const event = async (name: string, more: Partial<DodgyEvent> = {}): Promise<DodgyEvent> => {
  const e = { ...blankEvent(), name, ...more };
  await saveEvent(e);
  return e;
};
const names = async () => (await listEvents()).map((e) => e.name).sort();
const leads = async () => (await homeEvent()).ev?.name;
const home = (showing = true) => followTeam(() => showing);
let cup: DodgyEvent;

beforeEach(async () => {
  await clear();
  localStorage.clear();
  team = { default: '', canSend: false, trips: [trip('open'), trip('cup', { name: 'World Cup 2026', start: '2026-11-11', end: '' })], status: 200, saved: [] };
  cup = await event('World Cup 2026', { start: '2026-11-11', layoutIds: [TEAM_DEFAULT!] });
});

test('until someone picks one, or before the team’s app knows about it, nothing changes', async () => {
  assert.equal(await home(), false);
  delete team.default;
  team.canSend = true;
  assert.equal(await home(), true, 'Home can show the “Waiting for layout” field to whoever picks');
  assert.equal(await home(), false);
  assert.deepEqual([teamPick().can, teamPick().id], [true, undefined], 'and a button that can’t work yet stays away');
  assert.deepEqual([await names(), await leads(), localStorage.getItem(CURRENT_EVENT)], [['World Cup 2026'], undefined, null]);
});

test('a new default makes its event here, and Home leads with it, once', async () => {
  team.default = 'open';
  assert.equal(await home(), true);
  assert.deepEqual([await names(), await leads()], [['Test Open 2027', 'World Cup 2026'], 'Test Open 2027']);
  const e = (await homeEvent()).ev!;
  assert.deepEqual([e.place, e.start, e.checklist, e.teamTrip?.id], ['Test City', '2027-06-01', [], 'open']);
  assert.equal((await loadTournaments()).find((t) => t.id === e.tournamentId)!.teams.length, 2);
  assert.equal(await home(), false);
  pickEvent(cup);
  assert.equal(await home(), false);
  assert.equal(await leads(), 'World Cup 2026', 'someone who goes back to World Cup stays there');
});

test('a default that’s over doesn’t lead a device that gets it afterward', async () => {
  team.trips[0] = trip('open', { start: '2026-12-01', end: '2026-12-28' });
  team.default = 'open';
  await home();
  assert.deepEqual([await names(), await leads()], [['Test Open 2026', 'World Cup 2026'], undefined]);
});

test('it replaces World Cup 2026 and a pick that’s gone, but not another event someone picked', async () => {
  const other = await event('Other 2027');
  for (const [picked, after] of [[cup.id, 'Test Open 2027'], ['gone', 'Test Open 2027'], [other.id, 'Other 2027']]) {
    localStorage.clear();
    localStorage.setItem(CURRENT_EVENT, picked);
    team.default = 'open';
    await home();
    assert.equal(await leads(), after);
  }
  assert.equal((await names()).length, 3, 'and the event is there either way');
});

test('a Live event always leads', async () => {
  await saveEvent({ ...cup, status: 'live' });
  team.default = 'open';
  await home();
  assert.equal(await leads(), 'World Cup 2026');
  await saveEvent({ ...cup, status: 'closed' });
  assert.equal(await leads(), 'Test Open 2027');
});

test('changes to the trip come along, and what this device changed stays', async () => {
  team.default = 'open';
  await home();
  const e = (await homeEvent()).ev!;
  await saveEvent({ ...e, place: 'My Place' });
  team.trips[0] = trip('open', { version: 2, place: 'New Place', end: '2027-06-04', teams: ['Seattle Uprising', 'Late Entry'] });
  assert.equal(await home(), true);
  const now = (await homeEvent()).ev!;
  assert.deepEqual([now.place, now.end, now.teamTrip!.version], ['My Place', '2027-06-04', 2]);
  assert.deepEqual((await loadTournaments()).find((t) => t.id === now.tournamentId)!.teams.map((t) => t.name), ['Seattle Uprising', 'Late Entry']);
  assert.equal(await home(), false);
});

test('a team that drops out takes nothing with it that was typed in here', async () => {
  await set('library:teams', [{ id: 'l1', key: 'heat', name: 'Heat', players: [{ id: 'h1', name: 'Al Poe', number: '4' }], updatedAt: 1 }, { id: 'l2', key: 'impact', name: 'Impact', players: [{ id: 'i1', name: 'Jo Kim', number: '7' }], updatedAt: 1 }]);
  const going = ['Seattle Uprising', 'Heat', 'Impact', 'Local Boys', 'Nobody Yet'];
  team.trips[0] = trip('open', { teams: going });
  team.default = 'open';
  await home();
  const e = (await homeEvent()).ev!;
  const here = async () => (await loadTournaments()).find((t) => t.id === e.tournamentId)!;
  const tour = await here();
  const typed = { id: 'q', name: 'Ann', number: '1' };
  await saveTournament({ ...tour, teams: tour.teams.map((t) => (t.name === 'Local Boys' ? { ...t, players: [typed] } : t.name === 'Heat' ? { ...t, players: [{ ...t.players[0], number: '44' }] } : t)) });
  team.trips[0] = trip('open', { version: 2, teams: ['Seattle Uprising'] });
  await home();
  // The two that are only what the trip and the Library brought leave.
  assert.deepEqual((await here()).teams.map((t) => t.name), ['Seattle Uprising', 'Heat', 'Local Boys']);
  // Send to team asks before they come off, and never puts them back on the trip by itself.
  const { teams, stays } = await teamsHere((await homeEvent()).ev!);
  const c = compare((await homeEvent()).ev!, teams, team.trips[0], stays);
  assert.deepEqual([c.info.teams, c.same], [['Seattle Uprising'], false]);
  team.trips[0] = trip('open', { version: 3, teams: going });
  await home();
  const back = (await here()).teams;
  assert.deepEqual([back.length, back.find((t) => t.name === 'Local Boys')!.players, back.find((t) => t.name === 'Heat')!.players[0].number], [5, [typed], '44']);
});

test('an event of that name is used instead of a second one, and a closed or deleted one stays that way', async () => {
  const typed = await event('Test Open 2027', { notes: 'ours' });
  team.default = 'open';
  await home();
  assert.deepEqual([(await homeEvent()).ev!.id, (await homeEvent()).ev!.notes], [typed.id, 'ours']);
  await saveEvent({ ...(await homeEvent()).ev!, status: 'closed' });
  team.trips[0] = trip('open', { version: 2, place: 'New Place' });
  assert.equal(await home(), false);
  assert.equal((await loadAllEvents()).find((e) => e.id === typed.id)!.place, 'Test City');
  await deleteEvent(typed.id);
  assert.equal(await home(), false);
  assert.deepEqual(await names(), ['World Cup 2026']);
});

test('back to World Cup 2026, for everyone who was switched', async () => {
  team.default = 'open';
  await home();
  team.default = '';
  assert.equal(await home(), true);
  assert.equal(await leads(), 'World Cup 2026');
  team.default = 'open';
  await home();
  const other = await event('Other 2027');
  localStorage.setItem(CURRENT_EVENT, other.id);
  team.default = '';
  await home();
  assert.equal(await leads(), 'Other 2027');
});

test('hidden again, it’s gone from everyone who never used it, and comes back the same', async () => {
  const see = async () => [(await names()).join(), (await loadTournaments()).length, (await listLayouts()).map((l) => l.id).join()];
  const turn = async (id: string) => {
    team.default = id;
    await home();
    await homeField();
  };
  await turn('open');
  const shown = await see();
  const ids = (await loadTournaments()).map((t) => [t.id, t.teams.map((x) => x.id)]);
  assert.deepEqual(shown, ['Test Open 2027,World Cup 2026', 1, 'waiting-for-layout']);
  await turn('');
  assert.deepEqual(await see(), ['World Cup 2026', 0, '']);
  await turn('open');
  assert.deepEqual([await see(), (await loadTournaments()).map((t) => [t.id, t.teams.map((x) => x.id)])], [shown, ids]);
});

test('anything someone did there keeps it', async () => {
  const made = async () => (await loadAllEvents()).find((e) => e.teamTrip)!;
  const tour = async () => (await loadTournaments())[0];
  const did: Record<string, () => Promise<unknown>> = {
    'a note': async () => saveEvent({ ...(await made()), notes: 'Bring tape' }),
    'a to-do': async () => saveEvent({ ...(await made()), checklist: [{ id: 'c', text: 'Vans' }] }),
    'a new place': async () => saveEvent({ ...(await made()), place: 'My Place' }),
    'a new name': async () => saveEvent({ ...(await made()), name: 'Our Open 2027' }),
    'a layout': async () => saveEvent({ ...(await made()), layoutIds: ['mine'] }),
    'closed': async () => saveEvent({ ...(await made()), status: 'closed' }),
    'a schedule': async () => saveTournament({ ...(await tour()), games: [{ round: 'Bracket A', a: 'x', b: 'y', sa: 0, sb: 0, upcoming: true }] }),
    'the layout Scout uses': async () => saveTournament({ ...(await tour()), layoutId: TEAM_DEFAULT! }),
    'the tournament’s name': async () => saveTournament({ ...(await tour()), name: 'Ours' }),
    'its division': async () => saveTournament({ ...(await tour()), division: 'Semi-Pro X-Ball' }),
    'a detail Dodgy has later': async () => saveTournament({ ...(await tour()), later: 1 } as Tournament),
    'a team': async () => saveTournament({ ...(await tour()), teams: [...(await tour()).teams, { id: 'n', name: 'Mine', players: [] }] }),
    'a player': async () => saveTournament({ ...(await tour()), teams: (await tour()).teams.map((t) => ({ ...t, players: [...t.players, { id: 'p', name: 'Ann', number: '1' }] })) }),
    'a log': async () => { const t = await tour(); await saveMatch({ id: 'g', key: 'k', tournamentId: t.id, teamA: t.teams[0].id, teamB: t.teams[1].id, pitA: 'left', points: [], timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1, endedAt: 1 }); },
  };
  for (const [what, it] of Object.entries(did)) {
    await clear();
    localStorage.clear();
    await saveEvent(cup);
    team.default = 'open';
    await home();
    await it();
    team.default = '';
    await home();
    assert.deepEqual([(await loadAllEvents()).length, (await loadTournaments()).length, await leads()], [2, 1, 'World Cup 2026'], what);
  }
});

test('one that someone made, or that belongs to whoever picks the default, is never taken away', async () => {
  const mine = await eventFromTrip(team.trips[0], { ...blankEvent(), checklist: [] });
  team.default = 'open';
  await home();
  team.default = '';
  await home();
  assert.ok((await loadAllEvents()).some((e) => e.id === mine.id));
  await deleteEvent(mine.id);
  team.canSend = true;
  team.default = 'open';
  await home();
  team.default = '';
  await home();
  assert.equal((await names()).length, 2);
});

test('the changed “Waiting for layout” field stays too', async () => {
  const later = { later: 1 } as Partial<Layout>;
  for (const more of [(l: Layout) => ({ bunkers: l.bunkers.slice(1) }), () => ({ name: 'Mine' }), () => ({ event: { name: 'Mine' } }), () => later, undefined]) {
    team.default = 'open';
    await home();
    await homeField();
    const l = (await loadLayout('waiting-for-layout'))!;
    // Only looked at: leaving Build saves it.
    await saveLayout({ ...l, savedAt: 5, updatedAt: 5, ...more?.(l) });
    team.default = '';
    await home();
    assert.equal(!!(await loadLayout('waiting-for-layout')), !!more, String(more));
    await deleteLayout('waiting-for-layout');
    localStorage.removeItem('dodgy:waiting-layout');
  }
});

test('from one trip to the next', async () => {
  team.trips.push(trip('fake', { name: 'Fake City', start: '2027-09-01', end: '' }));
  team.default = 'open';
  await home();
  team.default = 'fake';
  await home();
  assert.equal(await leads(), 'Fake City 2027');
});

test('nothing switches in the middle of scouting a game', async () => {
  const now = Date.now();
  const game = (more: Partial<Match>) => saveMatch({ id: 'g', key: 'k', tournamentId: 't', teamA: 'a', teamB: 'b', pitA: 'left', points: [], timeoutsA: 0, timeoutsB: 0, createdAt: now - 3_600_000, updatedAt: now, ...more });
  team.default = 'open';
  await game({});
  await home();
  assert.equal(await leads(), undefined);
  assert.deepEqual([teamPick().id, teamPick().on], ['open', ''], 'though it’s known');
  // Over, someone else's, forgotten, or a World Cup 2026 game that came with Dodgy, which was saved when Dodgy was first opened.
  for (const more of [{ endedAt: 1 }, { imported: true }, { createdAt: now - 13 * 3_600_000 }, { createdAt: Date.UTC(2026, 10, 15), dayOnly: true }]) {
    localStorage.clear();
    await game(more);
    await home();
    assert.equal(teamPick().on, 'open', JSON.stringify(more));
  }
});

test('nothing changes under someone who left Home while it asked', async () => {
  team.default = 'open';
  assert.equal(await home(false), false);
  assert.deepEqual(await names(), ['World Cup 2026']);
  await Promise.all([home(), home()]);
  assert.equal((await names()).length, 2, 'and two looks at once make one event');
});

// ---- The button --------------------------------------------------------------------------------

test('only what the team already has can be made the default without a look first', async () => {
  team.canSend = true;
  const e = await event('Test Open 2027', { start: '2027-06-01' });
  assert.equal(await makeDefault(e), 'look', 'found by its name only');
  assert.equal(await makeDefault({ ...e, name: 'Fake City 2027' }), 'look', 'never sent');
  await followTeam(() => true);
  team.default = 'open';
  await home();
  const sent = (await homeEvent()).ev!;
  team.default = '';
  assert.equal(await makeDefault({ ...sent, place: 'New Place' }), 'look', 'changed since');
  assert.deepEqual(team.saved, []);
  assert.deepEqual(await makeDefault(sent), { ok: true, value: 'open' });
  assert.deepEqual([team.saved, teamPick()], [['open'], { id: 'open', can: true, on: 'open' }]);
});

test('whoever taps it has it on this device right away, whatever they had picked, and the same going back', async () => {
  team.canSend = true;
  const other = await event('Other 2027');
  const e = await event('Test Open 2027', { teamTrip: { id: 'open', version: 1 } });
  localStorage.setItem(CURRENT_EVENT, other.id);
  await setDefault('open');
  assert.equal(await leads(), 'Test Open 2027');
  localStorage.setItem(CURRENT_EVENT, e.id);
  await makeDefault(cup);
  assert.deepEqual([team.default, await leads()], ['', 'World Cup 2026']);
});

test('signed out, there’s no button, and a no changes nothing here', async () => {
  team.canSend = true;
  await askTeam();
  assert.equal(teamPick().can, true);
  assert.deepEqual(await setDefault('gone'), { ok: false, status: 404, error: 'No such trip.' });
  assert.equal(teamPick().id, '');
  team.status = 401;
  assert.equal((await setDefault('open')).ok, false);
  await askTeam();
  assert.deepEqual(teamPick(), { id: '', can: false, on: '' });
});
