// An event sent to another device as a file, the way "Share event" makes it and Import file reads it.
import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Tournament } from '../track/types.ts';
import type { GameNote } from '../track/gameNotes.ts';

const { clear, get, set } = await import('idb-keyval');
const { importAny, exportTournament, exportMatch, exportMatches } = await import('../track/io.ts');
const { loadTournaments, saveTournament } = await import('../track/store.ts');
const { addNote, clipAudio, listNotes } = await import('../track/gameNotesStore.ts');
const { blankEvent, loadAllEvents, saveEvent } = await import('./store.ts');
const { scoutNow } = await import('../track/scoutNow.ts');
const scoutTour = async () => (await scoutNow()).tour;

const game = { round: 'Bracket A', a: 'u', b: 'h', day: 'Fri', time: '9:00 AM', sa: 0, sb: 0, upcoming: true };
const tour = (more: Partial<Tournament> = {}): Tournament =>
  ({ id: 't', name: 'Test Open 2027', event: 'Test Open 2027', division: 'Pro X-Ball', layoutId: 'lay', teams: [{ id: 'u', name: 'Uprising', ours: true, players: [] }, { id: 'h', name: 'Heat', players: [] }], games: [game], scheduleAt: 1, createdAt: 1, updatedAt: 1, ...more });
const layout = { id: 'lay', name: 'Test layout', bunkers: [], zones: [], marks: [], createdAt: 1, updatedAt: 1 };

/** Its days are fixed ones, so today is too. */
mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-29T12:00:00') });
/** Two files made in the same millisecond have no first one, which only happens in tests: here the clock never stands still. */
const realNow = Date.now;
let last = 0;
Date.now = () => (last = Math.max(last + 1, realNow()));

/** What the app would hand to the share sheet. */
let sent = '';
Object.defineProperty(globalThis, 'navigator', { value: { canShare: () => true, share: async ({ files }: { files: File[] }) => void (sent = await files[0].text()) }, configurable: true });

/** As if another device had made it: tests have only one. */
const fromThere = (id = 'there') => (sent = sent.replaceAll(localStorage.getItem('device-id')!, id));

/** The sender's device, then what it sends. */
async function send(t: Tournament, event = {}) {
  await clear();
  await saveTournament(t);
  await set('layout:lay', layout);
  await saveEvent({ ...blankEvent(), id: 'theirs', name: t.name, place: 'Tampa, FL', start: '2027-06-01', end: '2027-06-04', tournamentId: 't', layoutIds: ['lay'], ...event });
  await exportTournament(t);
  return fromThere();
}
/** Another file, made on the sender's device while mine stays as it is. */
async function sendAgain(t: Tournament, event = {}) {
  sent = JSON.stringify({ dodgy: 'tournament', v: 1, tournament: t, event: { name: t.name, at: Date.now(), ...event } });
  return sent;
}
/** My device, on another event. */
async function mine(more = {}) {
  await clear();
  localStorage.clear();
  await saveTournament(tour({ id: 'wc', name: 'World Cup 2026', event: 'World Cup 2026', layoutId: undefined }));
  await saveEvent({ ...blankEvent(), id: 'wc', name: 'World Cup 2026', start: '2028-01-01', tournamentId: 'wc', ...more });
}
const event = async () => (await loadAllEvents()).find((e) => e.name === 'Test Open 2027')!;

beforeEach(async () => void (sent = ''));

test('an event sent as a file gets its event here, on its own layout, and Scout goes to it', async () => {
  const file = await send(tour());
  await mine();
  assert.equal(await importAny(file), 'Added 1 tournament. Scout is on Test Open 2027 now');
  const e = await event();
  assert.deepEqual([e.place, e.start, e.end, e.status, e.tournamentId, e.layoutIds], ['Tampa, FL', '2027-06-01', '2027-06-04', 'setup', 't', ['lay']]);
  assert.deepEqual([await scoutTour(), (await loadTournaments()).find((t) => t.id === 't')!.layoutId, ((await get('layout:lay')) as { eventId: string }).eventId], ['t', 'lay', e.id]);
  // Sent again: no second one, and it doesn't take over from what was picked since.
  localStorage.setItem('dodgy:currentEvent', 'wc');
  assert.equal(await importAny(file), 'Nothing new for Test Open 2027');
  assert.deepEqual([(await loadAllEvents()).length, await scoutTour()], [2, 'wc']);
});

test('one that’s over still opens, since someone brought it here', async () => {
  const file = await send(tour(), { start: '2026-06-01', end: '2026-06-04' });
  await mine();
  assert.equal(await importAny(file), 'Added 1 tournament. Scout is on Test Open 2027 now');
  assert.equal(await scoutTour(), 't');
});

test('a Live event keeps the lead, and it says so', async () => {
  const file = await send(tour());
  await mine({ status: 'live' });
  assert.equal(await importAny(file), 'Added 1 tournament. Test Open 2027 is in Prep. World Cup 2026 is Live, so Scout stays on it');
  assert.equal(await scoutTour(), 'wc');
});

test('an event made here by hand, still empty, takes it', async () => {
  const file = await send(tour());
  await mine();
  await saveEvent({ ...blankEvent(), id: 'hand', name: 'test open 2027' });
  await importAny(file);
  const all = await loadAllEvents();
  assert.deepEqual([all.length, all.find((e) => e.id === 'hand')!.tournamentId, all.find((e) => e.id === 'hand')!.layoutIds], [2, 't', ['lay']]);
});

test('a layout that’s in another event here stays there', async () => {
  const file = await send(tour());
  await mine({ layoutIds: ['lay'] });
  await set('layout:lay', { ...layout, eventId: 'wc' });
  await importAny(file);
  assert.deepEqual([(await event()).layoutIds, (await loadAllEvents()).find((e) => e.id === 'wc')!.layoutIds, (await loadTournaments()).find((t) => t.id === 't')!.layoutId], [[], ['lay'], 'lay']);
});

test('another division has no event of its own, and an old file with no details still works', async () => {
  const semi = await send(tour({ division: 'Semi-Pro X-Ball' }));
  await mine();
  assert.equal(await importAny(semi), 'Added 1 tournament');
  assert.equal((await loadAllEvents()).length, 1);
  const { event: _, start: __, ...old } = JSON.parse(await send(tour()));
  await mine();
  await importAny(JSON.stringify(old));
  assert.equal((await event()).tournamentId, 't');
});

test('a changed schedule comes when it’s sent again, and a result typed in here stays', async () => {
  const [first, again] = [await send(tour()), await send(tour({ games: [{ ...game, time: '1:00 PM' }, { ...game, round: 'Quarterfinals', day: 'Sun' }], scheduleAt: 5 }))];
  await mine();
  await importAny(first);
  const t = (await loadTournaments()).find((x) => x.id === 't')!;
  await saveTournament({ ...t, games: [{ ...t.games![0], sa: 4, sb: 2, upcoming: undefined }] });
  await importAny(again);
  const games = (await loadTournaments()).find((x) => x.id === 't')!.games!;
  assert.deepEqual(games.map((g) => [g.round, g.time, !!g.upcoming, g.sa, g.sb]), [['Bracket A', '1:00 PM', false, 4, 2], ['Quarterfinals', '9:00 AM', true, 0, 0]]);
  // Either file again changes nothing back.
  await importAny(first);
  await importAny(again);
  assert.deepEqual((await loadTournaments()).find((x) => x.id === 't')!.games, games);
});

const player = (number: string, name = 'Nick Last', id = 'p') => ({ id, number, name });
const withPlayers = (at: number, ...players: ReturnType<typeof player>[]) => tour({ updatedAt: at, teams: [{ id: 'u', name: 'Uprising', ours: true, players }, { id: 'h', name: 'Heat', players: [] }] });
const there = async () => (await loadTournaments()).find((x) => x.id === 't')!;

test('a place, dates, and numbers changed since the last file come along, and what was changed here stays', async () => {
  const one = await send(withPlayers(20, player('7'), player('8', 'Al Poe', 'q')));
  const two = await send(withPlayers(20, player('17'), player('18', 'Al Poe', 'q')), { place: 'Waco, TX', start: '2027-06-08', end: '2027-06-11' });
  await mine();
  await importAny(one);
  // Here, one number is changed by hand.
  const t = await there();
  await saveTournament({ ...t, teams: t.teams.map((x) => ({ ...x, players: x.players.map((p) => (p.id === 'q' ? { ...p, number: '88' } : p)) })) });
  assert.equal(await importAny(two), 'New for Test Open 2027: the place, the dates, and teams and players. Different in the file, so yours stayed: 1 player');
  const e = await event();
  assert.deepEqual([e.place, e.start, e.end], ['Waco, TX', '2027-06-08', '2027-06-11']);
  const numbers = async () => (await there()).teams[0].players.map((p) => p.number);
  assert.deepEqual(await numbers(), ['17', '88']);
  // The first file again, by mistake, puts nothing back.
  assert.equal(await importAny(one), 'A newer file of Test Open 2027 came before this one, so nothing was changed');
  assert.deepEqual([await numbers(), (await event()).place], [['17', '88'], 'Waco, TX']);
  // Changed on both: mine stays, and it says so.
  await saveEvent({ ...(await event()), place: 'Mine' });
  assert.equal(await importAny(await sendAgain(withPlayers(30, player('17'), player('19', 'Al Poe', 'q')), { place: 'Elsewhere', from: 'there' })), 'Nothing new for Test Open 2027. Different in the file, so yours stayed: the place and 1 player');
  assert.equal((await event()).place, 'Mine');
});

test('back and forth between two devices, each change goes over once, also one that’s changed back', async () => {
  const v1 = await send(withPlayers(1, player('7')));
  await mine();
  await importAny(v1);
  // Changed here and sent back: its file says what the two had the same.
  await saveEvent({ ...(await event()), place: 'Waco, TX' });
  await exportTournament(await there());
  const back = JSON.parse(sent);
  assert.equal(back.tournament.got.there.place, 'Tampa, FL');
  // On the first device, where a number was changed meanwhile, and which never got a file before.
  const me = localStorage.getItem('device-id')!;
  await clear();
  localStorage.setItem('device-id', 'there');
  await saveTournament(withPlayers(2, player('17')));
  await saveEvent({ ...blankEvent(), id: 'theirs', name: 'Test Open 2027', place: 'Tampa, FL', start: '2027-06-01', end: '2027-06-04', tournamentId: 't' });
  assert.match(await importAny(JSON.stringify(back)), /^New for Test Open 2027: the place( and the layout)?$/);
  assert.deepEqual([(await event()).place, (await there()).teams[0].players[0].number], ['Waco, TX', '17']);
  // And changed back to what it was at first.
  await sendAgain(withPlayers(3, player('7')), { from: me, place: 'Tampa, FL' });
  assert.match(await importAny(sent), /New for Test Open 2027: the place/);
  assert.equal((await event()).place, 'Tampa, FL');
});

test('made here by hand with its place and dates empty: they’re filled in, and typed ones stay', async () => {
  const file = await send(tour());
  await mine();
  await saveEvent({ ...blankEvent(), id: 'hand', name: 'Test Open 2027', place: 'My place' });
  await importAny(file);
  const e = await event();
  assert.deepEqual([e.id, e.place, e.start, e.end], ['hand', 'My place', '2027-06-01', '2027-06-04']);
});

test('a player only in the file is added, even when the schedule here is newer', async () => {
  const file = await send(withPlayers(10, player('7'), player('9', 'New One', 'n')));
  await clear();
  await saveTournament({ ...withPlayers(1, player('7')), scheduleAt: 50 });
  await importAny(file);
  assert.deepEqual((await there()).teams[0].players.map((p) => p.number), ['7', '9']);
});

test('a scout’s log never replaces a schedule, and a sent event drops none of my games', async () => {
  const typed = [game, { ...game, time: '1:00 PM' }, { ...game, day: 'Sat' }, { ...game, day: 'Sun' }];
  await clear();
  await saveTournament(tour({ games: typed, scheduleAt: 5 }));
  const theirs = tour({ games: [{ ...game, time: '2:00 PM' }], scheduleAt: 9 });
  await importAny(JSON.stringify({ dodgy: 'match', v: 1, tournament: theirs, match: { id: 'm', key: 't:h-u:Fri', tournamentId: 't', teamA: 'u', teamB: 'h', points: [], createdAt: 1, updatedAt: 1 } }));
  assert.deepEqual((await there()).games, typed);
  const said = await importAny(JSON.stringify({ dodgy: 'tournament', v: 1, tournament: { ...theirs, games: [{ ...game, day: 'Mon', time: '4:00 PM' }] } }));
  assert.match(said, /New for Test Open 2027: the schedule/);
  assert.equal((await there()).games!.length, 5);
});

test('a game’s notes and recordings are in its backup, and in nothing sent to others', async () => {
  await clear();
  const m = { id: 'm', key: 't:h-u:Fri', tournamentId: 't', teamA: 'u', teamB: 'h', points: [], pitA: 'left', timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1 } as never;
  const note = (more: Partial<GameNote>) => ({ kind: 'text', matchId: 'm', pointId: 'p1', phase: 0, beat: 1, at: 1, ...more }) as Omit<GameNote, 'id'>;
  await addNote(note({ text: 'They stack the snake', general: 'match', who: '#7 Last' }));
  await addNote(note({ kind: 'clip', text: 'Heat out', heard: 'heat owt', ms: 900 }), 'data:audio/mp4;base64,AAAA');
  await addNote(note({ matchId: 'other', text: 'Not this game' }));
  const had = (await listNotes()).filter((n) => n.matchId === 'm');
  // A log for other scouts, one or many, and an event: never what someone said.
  for (const share of [() => exportMatch(m, tour()), () => exportMatches([m], [tour()]), () => exportTournament(tour())]) {
    await share();
    assert.ok(sent.includes('Heat') && !/stack the snake|heat owt|data:audio/.test(sent) && !sent.includes('"heard"'));
  }
  await exportMatch(m, tour(), true);
  await clear();
  await importAny(sent);
  const got = await listNotes();
  assert.deepEqual(JSON.parse(JSON.stringify(got)), JSON.parse(JSON.stringify(had)));
  assert.equal(await clipAudio(got[1].id), 'data:audio/mp4;base64,AAAA');
  // Again, and with the game already here: nothing twice.
  await importAny(sent);
  assert.equal((await listNotes()).length, 2);
});
