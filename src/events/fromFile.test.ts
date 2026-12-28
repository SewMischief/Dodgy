// An event sent to another device as a file, the way "Share event" makes it and Import file reads it.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Tournament } from '../track/types.ts';
import type { GameNote } from '../track/gameNotes.ts';

const { clear, get, set } = await import('idb-keyval');
const { importAny, exportTournament, exportMatch, exportMatches } = await import('../track/io.ts');
const { loadTournaments, saveTournament } = await import('../track/store.ts');
const { addNote, clipAudio, listNotes } = await import('../track/gameNotesStore.ts');
const { blankEvent, loadAllEvents, saveEvent } = await import('./store.ts');
const { leadTourId } = await import('../track/scoutNow.ts');

const game = { round: 'Bracket A', a: 'u', b: 'h', day: 'Fri', time: '9:00 AM', sa: 0, sb: 0, upcoming: true };
const tour = (more: Partial<Tournament> = {}): Tournament =>
  ({ id: 't', name: 'Test Open 2027', event: 'Test Open 2027', division: 'Pro X-Ball', layoutId: 'lay', teams: [{ id: 'u', name: 'Uprising', ours: true, players: [] }, { id: 'h', name: 'Heat', players: [] }], games: [game], scheduleAt: 1, createdAt: 1, updatedAt: 1, ...more });
const layout = { id: 'lay', name: 'Test layout', bunkers: [], zones: [], marks: [], createdAt: 1, updatedAt: 1 };

/** What the app would hand to the share sheet. */
let sent = '';
Object.defineProperty(globalThis, 'navigator', { value: { canShare: () => true, share: async ({ files }: { files: File[] }) => void (sent = await files[0].text()) }, configurable: true });

/** The sender's device, then what it sends. */
async function send(t: Tournament, event = {}) {
  await clear();
  await saveTournament(t);
  await set('layout:lay', layout);
  await saveEvent({ ...blankEvent(), id: 'theirs', name: t.name, place: 'Tampa, FL', start: '2027-06-01', end: '2027-06-04', tournamentId: 't', layoutIds: ['lay'], ...event });
  await exportTournament(t);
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
  assert.deepEqual([await leadTourId(), (await loadTournaments()).find((t) => t.id === 't')!.layoutId, ((await get('layout:lay')) as { eventId: string }).eventId], ['t', 'lay', e.id]);
  // Sent again: no second one, and it doesn't take over from what was picked since.
  localStorage.setItem('dodgy:currentEvent', 'wc');
  assert.equal(await importAny(file), 'Added 1 tournament');
  assert.deepEqual([(await loadAllEvents()).length, await leadTourId()], [2, 'wc']);
});

test('a Live event keeps the lead, and it says so', async () => {
  const file = await send(tour());
  await mine({ status: 'live' });
  assert.equal(await importAny(file), 'Added 1 tournament. Test Open 2027 is in Prep. World Cup 2026 is Live, so Scout stays on it');
  assert.equal(await leadTourId(), 'wc');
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
  // The first file again changes nothing back.
  await importAny(first);
  assert.deepEqual((await loadTournaments()).find((x) => x.id === 't')!.games, games);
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
