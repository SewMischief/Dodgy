// Everyone who makes an event from the team's trip gets ids of their own for its tournament, teams, and players. A scout's
// game still has to land in the same one here, and combine with mine.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Match, Team, Tournament } from './types.ts';

const { clear, set } = await import('idb-keyval');
const { importAny, matchFile } = await import('./io.ts');
const { matchKey } = await import('./keys.ts');
const { listMatches, loadMatch, loadTournaments, saveMatch, saveTournament } = await import('./store.ts');
const { blankEvent, loadAllEvents, loadEvent, saveEvent } = await import('../events/store.ts');

const team = (id: string, name: string, players: string[]): Team => ({ id, name, players: players.map((p, i) => ({ id: `${id}${i}`, name: p, number: String(i) })) });
/** One device's own copy of the same tournament: `d` starts all of its ids. */
const tourOn = (d: string, more: Partial<Tournament> = {}): Tournament =>
  ({ id: `${d}tour`, name: 'Test Open 2027', division: 'Pro X-Ball', teams: [team(`${d}heat`, 'Heat', ['Ann', 'Bo']), team(`${d}twin`, 'Twins', ['Cy'])], createdAt: 1, updatedAt: 1, ...more });
const gameOn = (d: string, more: Partial<Match> = {}): Match => ({
  id: `${d}game`, key: matchKey(`${d}tour`, `${d}heat`, `${d}twin`, 'Fri'), tournamentId: `${d}tour`, teamA: `${d}heat`, teamB: `${d}twin`, label: 'Fri', pitA: 'left', timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1, staff: d,
  points: [{ id: 'p1', sideA: 'left', lineupA: [`${d}heat0`, `${d}heat1`], lineupB: [`${d}twin0`], beats: [1, 0, 0], done: true, winner: 'A', steps: { [`A:${d}heat0`]: [null] }, events: [{ id: 'e', phase: 0, beat: 1, kind: 'out', team: 'B', player: `${d}twin0`, x: 1, y: 1, by: { team: 'A', player: `${d}heat1` } }] }],
  ...more,
});
const file = (d: string, more: { trip?: string; start?: string; tournament?: Tournament; match?: Match } = {}) => JSON.stringify({ dodgy: 'match', v: 1, trip: 'trip', tournament: tourOn(d), match: gameOn(d), ...more });
const eventHere = (more = {}) => ({ ...blankEvent(), id: 'ev', name: 'Test Open 2027', tournamentId: 'mytour', teamTrip: { id: 'trip', version: 1 }, ...more });

beforeEach(async () => {
  await clear();
  await saveEvent(eventHere());
  await saveTournament(tourOn('my'));
});

test('a scout’s game from their own copy of the tournament lands in mine, and combines with my game', async () => {
  await saveMatch(gameOn('my'));
  assert.equal(await importAny(file('xx')), 'Added 1 match');
  const tours = await loadTournaments();
  assert.deepEqual(tours.map((t) => [t.id, t.teams.length, t.teams[0].players.length]), [['mytour', 2, 2]]);
  const theirs = (await loadMatch('xxgame'))!;
  assert.deepEqual({ ...theirs, imported: undefined }, { ...gameOn('my'), id: 'xxgame', staff: 'xx', imported: undefined });
  assert.equal(new Set((await listMatches()).map((m) => m.key)).size, 1);
});

test('teams and players only they have come along, by name', async () => {
  const theirs = tourOn('xx');
  theirs.teams[0].players.push({ id: 'xxnew', name: 'Dee', number: '7' });
  theirs.teams.push(team('xxlate', 'Late Entry', ['Eve']));
  await importAny(file('xx', { tournament: theirs }));
  const [t] = await loadTournaments();
  assert.deepEqual(t.teams.map((x) => [x.name, x.players.map((p) => p.name).join()]), [['Heat', 'Ann,Bo,Dee'], ['Twins', 'Cy'], ['Late Entry', 'Eve']]);
});

test('one name on two people goes by number, and a player nobody named goes by number only', async () => {
  const roster = (d: string, ...who: Array<[string, string]>) => [{ ...team(`${d}heat`, 'Heat', []), players: who.map(([name, number], i) => ({ id: `${d}p${i}`, name, number })) }, team(`${d}twin`, 'Twins', ['Cy'])];
  await saveTournament(tourOn('my', { teams: roster('my', ['Jo Kim', '4'], ['Jo Kim', '7'], ['', '15'], ['Unknown', '20'], ['Al Poe', '']) }));
  const theirs = roster('xx', ['Jo Kim', '7'], ['Jo Kim', '4'], ['Lee Ray', '15'], ['Unknown', '21'], ['Al Poe', '33']);
  await importAny(file('xx', { tournament: tourOn('xx', { teams: theirs }), match: gameOn('xx', { points: [{ ...gameOn('xx').points[0], lineupA: theirs[0].players.map((p) => p.id) }] }) }));
  assert.deepEqual((await loadMatch('xxgame'))!.points[0].lineupA, ['myp1', 'myp0', 'myp2', 'xxp3', 'myp4']);
});

test('nobody is guessed: with two of that name and no number to tell, a player stays their own', async () => {
  const roster = (d: string, ...who: Array<[string, string]>) => [{ ...team(`${d}heat`, 'Heat', []), players: who.map(([name, number], i) => ({ id: `${d}p${i}`, name, number })) }];
  const land = async (theirs: Array<[string, string]>) => {
    await saveTournament(tourOn('my', { teams: roster('my', ['Jo Kim', '4'], ['Jo Kim', '7']) }));
    const teams = roster('xx', ...theirs);
    await importAny(file('xx', { tournament: tourOn('xx', { teams }), match: gameOn('xx', { points: [{ ...gameOn('xx').points[0], lineupA: teams[0].players.map((p) => p.id) }] }) }));
    return (await loadMatch('xxgame'))!.points[0].lineupA;
  };
  assert.deepEqual(await land([['Jo Kim', '9']]), ['xxp0']);
  assert.deepEqual(await land([['Jo Kim', '9'], ['Jo Kim', '7']]), ['myp0', 'myp1'], 'the last one left is the last one left, in any order');
});

test('two teams of one name in two divisions stay apart, and a link counts for more than a name', async () => {
  const library = [{ id: 'pro', key: 'twins', name: 'Twins', players: [], updatedAt: 1 }, { id: 'semi', key: 'twins', name: 'Twins', division: 'Semi-Pro X-Ball', players: [], updatedAt: 1 }];
  await set('library:teams', library);
  const land = async (mine: Partial<Team>, theirs: Partial<Team>) => {
    await saveTournament(tourOn('my', { teams: [{ ...team('mytwin', 'Twins', []), ...mine }] }));
    await importAny(file('xx', { tournament: tourOn('xx', { teams: [{ ...team('xxtwin', 'Twins', []), ...theirs }] }) }));
    return (await loadMatch('xxgame'))!.teamB;
  };
  assert.equal(await land({ lib: 'pro' }, { lib: 'semi' }), 'xxtwin');
  assert.equal(await land({ lib: 'pro' }, {}), 'mytwin');
  assert.equal(await land({ lib: 'pro' }, { lib: 'made on their device' }), 'mytwin');
  assert.equal(await land({ lib: 'pro' }, { lib: 'pro', name: 'Twins of Tampa' }), 'mytwin');
});

test('one place on the trip, filled in by each of us as another team, stays two teams', async () => {
  await set('library:teams', [{ id: 'l1', key: 'heat', name: 'Heat', players: [], updatedAt: 1 }, { id: 'l2', key: 'impact', name: 'Impact', players: [], updatedAt: 1 }]);
  const filled = (d: string, name: string, player: string) => tourOn(d, { teams: [{ ...team('trip-tbd', name, []), players: [{ id: `${d}p`, name: player, number: '1' }] }, team('trip-twins', 'Twins', [])] });
  const land = async (theirs: string, mine = 'Impact') => {
    await saveTournament(filled('my', mine, 'Ann'));
    const sent = () => file('xx', { tournament: filled('xx', theirs, 'Zoe'), match: gameOn('xx', { teamA: 'trip-tbd', teamB: 'trip-twins' }) });
    await importAny(sent());
    await importAny(sent());
    const m = (await loadMatch('xxgame'))!;
    const { teams } = (await loadTournaments())[0];
    return [teams.find((t) => t.id === m.teamA)!.name, m.key.includes(m.teamA), teams.map((t) => `${t.name}: ${t.players.map((p) => p.name)}`)];
  };
  assert.deepEqual(await land('Heat'), ['Heat', true, ['Impact: Ann', 'Twins: ', 'Heat: Zoe']]);
  // The Library knows only one of these, so it's one team, spelled two ways.
  assert.deepEqual(await land('Impakt'), ['Impact', true, ['Impact: Ann,Zoe', 'Twins: ']]);
});

test('a team goes by its name before its id', async () => {
  await saveTournament(tourOn('my', { teams: [team('one', 'Impact', []), team('two', 'Heat', [])] }));
  await importAny(file('xx', { tournament: tourOn('xx', { teams: [team('one', 'Heat', []), team('two', 'Impact', [])] }), match: gameOn('xx', { teamA: 'one', teamB: 'two' }) }));
  const m = (await loadMatch('xxgame'))!;
  assert.deepEqual([m.teamA, m.teamB, (await loadTournaments())[0].teams.length], ['two', 'one', 2]);
});

test('a team each of us added to the same tournament isn’t there twice', async () => {
  await importAny(file('xx', { trip: undefined, tournament: tourOn('xx', { id: 'mytour' }), match: gameOn('xx', { tournamentId: 'mytour' }) }));
  assert.equal((await loadTournaments())[0].teams.length, 2);
  assert.equal((await loadMatch('xxgame'))!.teamA, 'myheat');
});

test('two people who each typed the tournament in still combine: it goes by its name, with the year', async () => {
  await saveMatch(gameOn('my'));
  await importAny(file('xx', { trip: undefined, tournament: tourOn('xx', { name: 'test  open 2027' }) }));
  assert.deepEqual((await loadTournaments()).map((t) => t.id), ['mytour']);
  assert.equal(new Set((await listMatches()).map((m) => m.key)).size, 1);
});

test('another year’s, another division’s, another trip’s, or one months apart stays its own', async () => {
  const tours = async (more: Parameters<typeof file>[1]) => {
    await clear();
    await saveEvent(eventHere({ start: '2027-06-01' }));
    await saveTournament(tourOn('my'));
    await importAny(file('xx', { trip: undefined, ...more }));
    return (await loadTournaments()).length;
  };
  assert.equal(await tours({ tournament: tourOn('xx', { name: 'Test Open 2026' }) }), 2);
  assert.equal(await tours({ tournament: tourOn('xx', { division: 'Semi-Pro X-Ball' }) }), 2);
  assert.equal(await tours({ trip: 'other' }), 2);
  assert.equal(await tours({ start: '2027-10-01' }), 2);
  assert.equal(await tours({ start: '2027-06-02' }), 1);
});

test('an event here with no teams yet takes the tournament that comes with a game', async () => {
  await clear();
  await saveEvent(eventHere({ tournamentId: undefined }));
  await importAny(file('xx'));
  assert.equal((await loadEvent('ev'))!.tournamentId, 'xxtour');
});

test('a schedule and brackets come along when mine has none, for my teams', async () => {
  const games = [{ round: 'Bracket A', a: 'xxheat', b: 'xxtwin', sa: 0, sb: 0, upcoming: true }];
  const brackets = [{ id: 'b', name: 'Bracket A', kind: 'prelim' as const, teamIds: ['xxtwin', 'xxheat'] }];
  await importAny(JSON.stringify({ dodgy: 'tournament', v: 1, trip: 'trip', tournament: tourOn('xx', { games, brackets }) }));
  const [t] = await loadTournaments();
  assert.deepEqual([t.id, t.games![0].a, t.games![0].b, t.brackets![0].teamIds], ['mytour', 'myheat', 'mytwin', ['mytwin', 'myheat']]);
});

test('my tournament never points at a layout that isn’t on this device', async () => {
  const theirs = file('xx', { tournament: tourOn('xx', { layoutId: 'theirs' }) });
  await importAny(theirs);
  assert.equal((await loadTournaments())[0].layoutId, undefined);
  await set('layout:theirs', { id: 'theirs', bunkers: [], zones: [] });
  await importAny(theirs);
  assert.equal((await loadTournaments())[0].layoutId, 'theirs');
});

test('and neither does one that’s new here', async () => {
  await clear();
  await importAny(file('xx', { trip: undefined, tournament: tourOn('xx', { layoutId: 'theirs' }) }));
  assert.deepEqual((await loadTournaments()).map((t) => [t.id, t.layoutId]), [['xxtour', undefined]]);
});

test('with two of one name here, a log goes to the one an event uses', async () => {
  await clear();
  // An older Dodgy brought this one in as its own.
  await saveTournament(tourOn('old', { updatedAt: 9 }));
  await saveTournament(tourOn('my'));
  await saveEvent(eventHere());
  await importAny(file('xx', { trip: undefined }));
  assert.equal((await loadMatch('xxgame'))!.tournamentId, 'mytour');
});

test('a file says which trip its tournament is, and its first day', async () => {
  await saveEvent(eventHere({ start: '2027-06-01' }));
  const events = await loadAllEvents();
  assert.equal(matchFile(gameOn('my'), tourOn('my'), events).trip, 'trip');
  assert.equal(matchFile(gameOn('my'), tourOn('my'), events).start, '2027-06-01');
  assert.equal(matchFile(gameOn('xx'), tourOn('xx'), events).trip, undefined);
});

const pointed = (d: string, n: number, more: Partial<Match> = {}) => {
  const [first] = gameOn(d).points;
  return gameOn(d, { points: Array.from({ length: n }, (_, i) => ({ ...first, id: `p${i + 1}` })), ...more });
};
const points = async (id: string) => (await loadMatch(id))!.points.length;

test('an older file doesn’t take the place of a teammate’s newer log', async () => {
  await importAny(file('xx', { match: pointed('xx', 3, { updatedAt: 30 }) }));
  assert.match(await importAny(file('xx', { match: pointed('xx', 1, { updatedAt: 10, picks: { q: 'a' } }) })), /1 already here.*newer, so it stayed/);
  assert.equal(await points('xxgame'), 3);
  // What was settled in it still counts.
  assert.deepEqual((await loadMatch('xxgame'))!.picks, { q: 'a' });
  await importAny(file('xx', { match: pointed('xx', 5, { updatedAt: 50 }) }));
  assert.equal(await points('xxgame'), 5);
});

test('my own log comes back from a newer file, and stays mine', async () => {
  const sent = (n: number, updatedAt: number) => file('my', { match: pointed('my', n, { updatedAt }) });
  await saveMatch(pointed('my', 2, { updatedAt: 20 }));
  assert.match(await importAny(sent(1, 10)), /newer, so it stayed/);
  assert.equal(await points('mygame'), 2);
  assert.equal(await importAny(sent(4, 40)), 'Added 1 match');
  assert.equal(await points('mygame'), 4);
  assert.ok(!(await loadMatch('mygame'))!.imported);
  // A newer one without points that mine has never drops them.
  assert.match(await importAny(sent(3, 60)), /yours stayed/);
  assert.equal(await points('mygame'), 4);
});

test('a newer file with fewer calls in a point doesn’t take the place of my fuller log, and Game over stays', async () => {
  const withCalls = (n: number, more: Partial<Match> = {}) => {
    const m = pointed('my', 2, more);
    const [e] = m.points[1].events;
    m.points[1] = { ...m.points[1], done: undefined, winner: undefined, events: Array.from({ length: n }, (_, i) => ({ ...e, id: `c${i}` })) };
    return m;
  };
  const calls = async () => (await loadMatch('mygame'))!.points[1].events.length;
  await saveMatch(withCalls(9, { updatedAt: 50, endedAt: 50 }));
  assert.match(await importAny(file('my', { match: withCalls(3, { updatedAt: 60 }) })), /1 already here.*things that aren’t in the file, so yours stayed/);
  assert.equal(await calls(), 9);
  // A timeout only mine has.
  await saveMatch(withCalls(9, { updatedAt: 50, endedAt: 50, timeoutsA: 1 }));
  assert.match(await importAny(file('my', { match: withCalls(9, { updatedAt: 60 }) })), /yours stayed/);
  // One with everything mine has comes in, and the game is still over.
  assert.equal(await importAny(file('my', { match: withCalls(10, { updatedAt: 60, timeoutsA: 1 }) })), 'Added 1 match');
  assert.deepEqual([await calls(), (await loadMatch('mygame'))!.endedAt], [10, 50]);
});
