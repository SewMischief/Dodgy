// Taking a team, a player, or a tournament off: what goes with it, and what its scouted games keep.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Game, Match, Team, Tournament } from './types.ts';

const { clear, get, set } = await import('idb-keyval');
const { askTeam, withNames, withoutTeam } = await import('./takenOff.ts');
const { deleteMatch, deleteTournament, loadMatch, loadTournaments, saveMatch, saveTournament } = await import('./store.ts');
const { exportTournament, importAny, matchFile } = await import('./io.ts');
const { K_TEAMS, saveTeam } = await import('../library/store.ts');
const { blankEvent, loadEvent, saveEvent } = await import('../events/store.ts');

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

test('put back in a game they were in, they’re marked, so nothing offers them for a point', () => {
  const past = [{ id: 'us', name: 'Seattle Uprising', players: [person('bo', 'Bo Birch', '2')] }, { id: 'xf', name: 'X-Factor', players: [person('kim', 'Kim King')] }];
  const off = (m: Match) => withNames({ ...without(roster(), 'bo'), past }, [m]).teams.map((x) => [x.name, x.players.filter((p) => p.off).map((p) => p.name).join()]);
  assert.deepEqual(off(scouted()), [['Seattle Uprising', 'Bo Birch'], ['Heat', '']]);
  // A whole team that was taken off is still who plays for it in its own games.
  assert.deepEqual(off(scouted('m2', { teamB: 'xf' })), [['Seattle Uprising', 'Bo Birch'], ['Heat', ''], ['X-Factor', '']]);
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

test('a roster saved in the Library keeps who was scouted: the same person, and the ones it dropped', async () => {
  const lib = { id: 'lib-us', key: 'seattle uprising', name: 'Seattle Uprising', ours: true, updatedAt: 1, players: [person('L1', 'Ann Ash', '11'), { ...person('L2', 'Bo Birch', '2'), pid: 'P-bo' }, person('L4', 'Eve Elm', '5')] };
  await set(K_TEAMS, [lib]);
  await saveEvent({ id: 'ev', name: 'Cup', status: 'setup', createdAt: 1, updatedAt: 1, layoutIds: [], checklist: [], tournamentId: 't' });
  const t = roster();
  await saveTournament({ ...t, teams: t.teams.map((x) => (x.id === 'us' ? { ...x, lib: 'lib-us' } : x)) });
  await saveMatch(scouted('m', { points: [{ ...scouted().points[0], lineupA: ['ann', 'bo', 'cy'] }] }));
  await saveTeam(lib);
  const [now] = await loadTournaments();
  assert.deepEqual(now.teams.find((x) => x.id === 'us')!.players.map((p) => [p.id, p.pid, p.number, p.name]), [['ann', 'L1', '11', 'Ann Ash'], ['bo', 'P-bo', '2', 'Bo Birch'], ['L4', 'L4', '5', 'Eve Elm']]);
  assert.deepEqual((await toursOf([scouted('m', { points: [{ ...scouted().points[0], lineupA: ['ann', 'bo', 'cy'] }] })]))[0].teams.find((x) => x.id === 'us')!.players.map((p) => p.name), ['Ann Ash', 'Bo Birch', 'Eve Elm', 'Cy Cole']);
});

test('and never gives two of them one id', async () => {
  // Ann is two on the event's roster: one with her id, and one that says it's her. Bo has the name of the first.
  const lib = { id: 'lib-us', key: 'seattle uprising', name: 'Seattle Uprising', ours: true, updatedAt: 1, players: [person('L1', 'Ann Ash'), person('L2', 'Bo Birch')] };
  await set(K_TEAMS, [lib]);
  await saveEvent({ id: 'ev', name: 'Cup', status: 'setup', createdAt: 1, updatedAt: 1, layoutIds: [], checklist: [], tournamentId: 't' });
  await saveTournament(roster({ teams: [{ id: 'us', lib: 'lib-us', name: 'Seattle Uprising', players: [person('L1', 'Bo Birch'), { ...person('ann', 'A. Ash'), pid: 'L1' }] }] }));
  await saveTeam(lib);
  assert.deepEqual((await loadTournaments())[0].teams[0].players.map((p) => [p.id, p.name]), [['L1', 'Ann Ash'], ['L2', 'Bo Birch']]);
});

// ---- A game's own log: sent to another scout, or kept as its backup ----------------------------

/** What the app would hand to the share sheet. */
let sent = '';
Object.defineProperty(globalThis, 'navigator', { value: { canShare: () => true, share: async ({ files }: { files: File[] }) => void (sent = await files[0].text()) }, configurable: true });

const logFile = async (m = scouted()) => matchFile(m, (await loadTournaments(true, true)).find((t) => t.id === m.tournamentId)!, []);
const logOf = async (m = scouted()) => JSON.stringify(await logFile(m));
/** From here on it's another device, with only these on it. */
const onAnother = async (...tours: Tournament[]) => {
  await clear();
  for (const t of tours) await saveTournament(t);
};
/** Every list on the device: its tournaments, their teams, and their players. */
const lists = async () => names(await loadTournaments());
/** What a saved game's screens call its two teams and who played. */
const inIt = async (id = 'm') => {
  const m = (await loadMatch(id))!;
  const teams = (await toursOf([m])).find((t) => t.id === m.tournamentId)?.teams;
  return ([[m.teamA, m.points[0].lineupA], [m.teamB, m.points[0].lineupB]] as const).map(([id, who]) => {
    const t = teams?.find((x) => x.id === id);
    return `${t?.name}: ${who.map((p) => t?.players.find((x) => x.id === p)?.name).join(', ')}`;
  });
};
const EVERYONE = ['Seattle Uprising: Ann Ash, Bo Birch', 'Heat: Dee Dunn'];

/** What's deleted, how, and what's then on a device that never had it. */
const DELETED: Array<[string, () => Promise<void>, Tournament[]]> = [
  ['a player', () => saveTournament(without(roster(), 'bo')), [without(roster(), 'bo')]],
  ['a team', () => saveTournament(withoutTeam(roster(), 'heat')), [withoutTeam(roster(), 'heat')]],
  ['the tournament', () => deleteTournament('t'), []],
];

for (const [what, remove, others] of DELETED) {
  test(`with ${what} deleted, opening the game’s own log or backup here brings only the game back`, async () => {
    await saveTournament(roster());
    await saveMatch(scouted());
    await remove();
    const [was, log] = [await lists(), await logOf()];
    for (const gone of [false, true]) {
      if (gone) await deleteMatch('m');
      assert.match(await importAny(log), gone ? /^Added 1 match/ : /^Added 1 already here$/);
      assert.deepEqual(await lists(), was);
      assert.deepEqual(await inIt(), EVERYONE);
    }
  });

  test(`${what} deleted there isn’t put in anyone’s lists by the log, and its game names everyone`, async () => {
    await saveTournament(roster());
    await saveMatch(scouted());
    await remove();
    const log = await logOf();
    await onAnother(...others);
    const was = await lists();
    await importAny(log);
    assert.deepEqual(await lists(), was);
    assert.deepEqual(await inIt(), EVERYONE);
    // Nor by that device's own event, sent back.
    for (const t of await loadTournaments()) {
      await exportTournament(t);
      assert.equal(/Bo Birch/.test(sent), JSON.stringify(others).includes('Bo Birch'));
      assert.equal(/Dee Dunn/.test(sent), JSON.stringify(others).includes('Dee Dunn'));
    }
  });
}

test('a log says who was taken off apart from the roster, and only who’s in its game', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveTournament(without(roster(), 'bo', 'cy'));
  const f = await logFile();
  assert.deepEqual(names([f.tournament]), ['Seattle Uprising: 1 Ann Ash', 'Heat: 4 Dee Dunn']);
  assert.deepEqual(f.tournament.past, [{ id: 'us', name: 'Seattle Uprising', ours: true, players: [{ ...person('bo', 'Bo Birch', '2'), pid: 'P-bo' }] }]);
  // Nobody was: then there's nothing about it.
  assert.equal(JSON.stringify(matchFile(scouted(), roster(), [])).includes('past'), false);
});

test('on a device that never had the tournament, its log brings the roster as it is now', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveTournament(without(roster(), 'bo'));
  const log = await logOf();
  await onAnother();
  assert.equal(await importAny(log), 'Added 1 match');
  assert.deepEqual(await lists(), ['Seattle Uprising: 1 Ann Ash, 3 Cy Cole', 'Heat: 4 Dee Dunn']);
  assert.deepEqual(await inIt(), EVERYONE);
});

test('and with the tournament deleted there, it says where its game is', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await deleteTournament('t');
  const log = await logOf();
  await onAnother();
  assert.equal(await importAny(log), 'Added 1 match. Cup was deleted, so its games are in Stats, All tournaments');
  // The same tournament, sent by someone who still has it, is a tournament again.
  await importAny(JSON.stringify(matchFile(scouted('m2'), roster(), [])));
  assert.deepEqual(await lists(), names([roster()]));
});

/** The same cup typed in on another device: the same names, and ids of its own. */
const typedThere = (): Tournament => JSON.parse(JSON.stringify(roster()).replace(/"id":"(\w+)"/g, '"id":"my-$1"'));

test('someone taken off there who’s on the roster here is that one', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveTournament(without(withoutTeam(roster(), 'heat'), 'bo'));
  const log = await logOf();
  await onAnother(typedThere());
  const was = await lists();
  await importAny(log);
  assert.deepEqual(await lists(), was);
  const [t] = await loadTournaments();
  assert.equal(t.past, undefined);
  const m = (await loadMatch('m'))!;
  assert.deepEqual([m.tournamentId, m.teamA, m.teamB, m.points[0].lineupA, m.points[0].lineupB, m.points[0].events[0].player], ['my-t', 'my-us', 'my-heat', ['my-ann', 'my-bo'], ['my-dee'], 'my-bo']);
});

test('someone typed in again after being taken off is still the one of that name here', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  const again = without(roster(), 'bo');
  again.teams[0].players.push(person('bo-again', 'Bo Birch', '2'));
  await saveTournament(again);
  const log = await logOf();
  await onAnother(typedThere());
  const was = await lists();
  await importAny(log);
  assert.deepEqual(await lists(), was, 'nobody is there twice');
  assert.deepEqual(await inIt(), EVERYONE);
});

test('someone taken off here whom a teammate still has comes back as the same one, not as a second', async () => {
  await saveTournament(roster());
  await saveMatch(scouted());
  await saveTournament(without(withoutTeam(roster(), 'heat'), 'bo'));
  const theirs = typedThere();
  const game = JSON.parse(JSON.stringify(scouted('m2')).replace(/"(t|us|heat|ann|bo|dee)"/g, '"my-$1"')) as Match;
  await importAny(JSON.stringify(matchFile(game, theirs, [])));
  const [t] = await loadTournaments();
  assert.deepEqual([names([t]), t.past], [['Seattle Uprising: 1 Ann Ash, 3 Cy Cole, 2 Bo Birch', 'Heat: 4 Dee Dunn'], undefined]);
  const [mine, got] = [(await loadMatch('m'))!, (await loadMatch('m2'))!];
  assert.deepEqual([got.teamA, got.teamB, got.points[0].lineupA, got.points[0].lineupB], [mine.teamA, mine.teamB, mine.points[0].lineupA, mine.points[0].lineupB]);
});

test('a trip’s event here isn’t tied to a tournament that was deleted there', async () => {
  const event = { ...blankEvent(), id: 'ev', name: 'Cup', teamTrip: { id: 'trip', version: 1 } };
  await saveTournament(roster());
  await saveMatch(scouted());
  await deleteTournament('t');
  const [gone] = await loadTournaments(true, true);
  const log = matchFile(scouted(), gone, [{ ...event, tournamentId: 't' }]);
  assert.equal(log.trip, 'trip');
  await onAnother();
  await saveEvent(event);
  await importAny(JSON.stringify(log));
  assert.equal((await loadEvent('ev'))!.tournamentId, undefined);
  assert.deepEqual(await inIt(), EVERYONE);
  // One that's still there does become the event's.
  await importAny(JSON.stringify({ ...log, tournament: roster() }));
  assert.equal((await loadEvent('ev'))!.tournamentId, 't');
});

test('two scouts’ logs from a tournament that’s deleted everywhere name everyone in both games', async () => {
  const bay: Team = { id: 'bay', name: 'Bay Nine', players: [person('lee', 'Lee Laurel', '6')] };
  const next = scouted('m2', { key: 't:bay:us:m2', teamB: 'bay', points: [{ ...scouted().points[0], lineupB: ['lee'], events: [] }] });
  await saveTournament(roster({ teams: [...roster().teams, bay] }));
  await saveMatch(next);
  await deleteTournament('t');
  const log = await logOf(next);
  await onAnother(roster());
  await saveMatch(scouted());
  await deleteTournament('t');
  await importAny(log);
  assert.deepEqual(await lists(), []);
  assert.deepEqual([await inIt(), await inIt('m2')], [EVERYONE, [EVERYONE[0], 'Bay Nine: Lee Laurel']]);
});

test('a place on the list filled in as another team there never renames the one taken off here', async () => {
  // Both devices have the trip's open place: here it was Heat, there it's Infamous.
  await set(K_TEAMS, ['Heat', 'Infamous'].map((name) => ({ id: name, key: name.toLowerCase(), name, players: [], updatedAt: 1 })));
  const theirs = roster();
  theirs.teams[1] = { id: 'heat', name: 'Infamous', players: [person('ike', 'Ike Ito', '4')] };
  const m2 = scouted('m2', { points: [{ ...scouted().points[0], lineupB: ['ike'], events: [] }] });
  for (const there of [theirs, { ...withoutTeam(theirs, 'heat'), past: [theirs.teams[1]] }]) {
    await saveTournament(roster());
    await saveMatch(scouted());
    await saveTournament(withoutTeam(roster(), 'heat'));
    await importAny(JSON.stringify(matchFile(m2, there, [])));
    assert.deepEqual([await inIt(), await inIt('m2')], [EVERYONE, [EVERYONE[0], 'Infamous: Ike Ito']]);
    for (const id of ['m', 'm2']) await deleteMatch(id);
    await deleteTournament('t');
  }
});
