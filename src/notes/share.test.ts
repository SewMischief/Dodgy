// What someone writes about an event is only for this device: it never goes along when its layout, its tournament, or the
// closed event is sent.
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { DodgyEvent } from '../events/types.ts';
import type { Layout } from '../lib/types.ts';
import type { Breakout, Tournament } from '../track/types.ts';

const { clear, get, set } = await import('idb-keyval');
const { codeToLayout, layoutFile, layoutToCode } = await import('../lib/share.ts');
const { exportTournament, importAny } = await import('../track/io.ts');
const { saveTournament } = await import('../track/store.ts');
const { addNote, clipAudio, listNotes } = await import('../track/gameNotesStore.ts');
const { blankEvent, loadEvent, saveEventInfo } = await import('../events/store.ts');
const { loadLayout, saveLayout } = await import('../lib/store.ts');
const archive = await import('../archive/store.ts');

let sent = '';
Object.defineProperty(globalThis, 'navigator', { value: { canShare: () => true, share: async ({ files }: { files: File[] }) => void (sent = await files[0].text()) }, configurable: true });
beforeEach(() => clear());
afterEach(() => (sent = ''));

const PRIVATE = 'Coach is thinking about benching two starters';
const TEAM = 'Meet at the pit at 8';
const layout: Layout = {
  id: 'f1', name: 'Test layout', createdAt: 1, updatedAt: 5, savedAt: 5, bunkers: [{ id: 'w', typeId: 'giantwedge', x: 75, y: 60, rot: 0, orientation: 'lying' }], zones: [], marks: [],
  notes: [{ id: 'n1', text: 'Only mine', at: 1 }, { id: 'n2', text: TEAM, at: 2, team: true }],
} as never;
const tour: Tournament = { id: 't', name: 'Test Open 2027', division: 'Pro X-Ball', layoutId: 'f1', teams: [{ id: 'h', name: 'Heat', players: [] }], createdAt: 1, updatedAt: 1 };
const event: DodgyEvent = {
  ...blankEvent(), id: 'e1', name: 'Test Open 2027', place: 'Tampa, FL', start: '2027-02-05', end: '2027-02-07', notes: PRIVATE, layoutIds: ['f1'], tournamentId: 't',
  checklist: [{ id: 'c1', text: 'Ask the ref about lane 3' }], trip: { people: [{ id: 'p', name: 'Al Test', role: 'player', flightIn: 'ZZ 123' }], days: [], packing: [], costs: [], hotel: 'Test Inn', updatedAt: 1 },
};
/** An event with notes, the way the app saves them: on the event, and on its layout. */
async function noted() {
  await saveLayout(layout);
  await saveTournament(tour);
  await saveEventInfo(event);
  assert.equal((await loadLayout('f1'))!.event!.notes, PRIVATE);
}

test('a layout’s file and code have its team notes, its place, and its dates, and never the event’s notes', async () => {
  await noted();
  const l = (await loadLayout('f1'))!;
  for (const text of [await layoutFile(l).text(), layoutToCode(l)]) {
    const got = codeToLayout(text);
    assert.deepEqual(got.event, { name: 'Test Open 2027', place: 'Tampa, FL', start: '2027-02-05', end: '2027-02-07' });
    assert.deepEqual(got.notes!.map((n) => n.text), [TEAM]);
  }
  assert.equal(l.event!.notes, PRIVATE, 'they stay here');
});

test('our breakouts go along with a layout as they’re drawn, and no private note with them or in them', async () => {
  await noted();
  const l = (await loadLayout('f1'))!;
  const steps = [{ beat: 1, x: 40, y: 20, path: [3, 60, 40, 20], shots: [{ a: 0.2, b: 0.5, tx: 90, ty: 20, still: true }], tx: 1, ty: 2, shooting: true, fire: true, burst: [0, 1] }];
  const kept = { note: PRIVATE, notes: [{ id: 'n3', text: 'Only mine', at: 1 }], said: 'Only mine' };
  const ours = [{ ...kept, id: 'a', layoutId: 'f1', name: 'Fast snake', own: true, slots: [{ ...kept, label: 'P1', steps: [{ ...kept, ...steps[0] }] }], updatedAt: 1 }] as Breakout[];
  const code = layoutToCode(l, ours);
  for (const text of [await layoutFile(l, ours).text(), Buffer.from(code.slice(code.indexOf(':') + 1), 'base64').toString()]) {
    const got = JSON.parse(text);
    assert.deepEqual(got.breakouts, [{ id: 'a', name: 'Fast snake', own: true, slots: [{ label: 'P1', steps }] }]);
    assert.deepEqual(got.notes.map((n: { text: string }) => n.text), [TEAM]);
    for (const words of [PRIVATE, 'Only mine']) assert.ok(!text.includes(words), words);
  }
});

test('Share event leaves out the event’s notes, to-dos, and trip', async () => {
  await noted();
  await exportTournament(tour);
  assert.ok(sent.includes('Tampa, FL') && sent.includes(TEAM));
  for (const words of [PRIVATE, 'Only mine', 'lane 3', 'ZZ 123', 'Test Inn']) assert.ok(!sent.includes(words), words);
  // On the next device it all works without them.
  const file = sent;
  await clear();
  await importAny(file);
  assert.equal((await loadLayout('f1'))!.event!.place, 'Tampa, FL');
});

test('a closed event’s file leaves out its notes, to-dos, and trip, and its games’ notes and recordings; they stay here', async () => {
  await noted();
  await set('track:matches', [{ id: 'm1', key: 't:h:x:', tournamentId: 't' }]);
  await set('track:match:m1', { id: 'm1', key: 't:h:x:', tournamentId: 't', teamA: 'h', teamB: 'x', label: '', pitA: 'left', timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1, points: [] });
  const clip = await addNote({ kind: 'clip', matchId: 'm1', pointId: 'p1', phase: 0, beat: 0, at: 1, text: 'Their snake guy limps', mime: 'audio/mp4', bytes: 9 }, 'data:audio/mp4;base64,Q0xJUA==');
  await saveEventInfo({ ...(await loadEvent('e1'))!, status: 'closed' });
  await archive.packClosedEvents();
  const file = (await archive.packToShare('e1'))!;
  assert.ok(file.includes('Tampa, FL') && file.includes(TEAM) && file.includes('"m1"'));
  for (const words of [PRIVATE, 'Only mine', 'lane 3', 'ZZ 123', 'Test Inn', 'limps', 'Q0xJUA']) assert.ok(!file.includes(words), words);

  // Here, the Archive still has them, and Reopen brings them back.
  await archive.reopen('e1');
  const e = (await loadEvent('e1'))!;
  assert.deepEqual([e.notes, e.checklist.length, e.trip?.hotel, (await loadLayout('f1'))!.event!.notes], [PRIVATE, 1, 'Test Inn', PRIVATE]);
  assert.deepEqual([(await listNotes()).map((n) => n.text), await clipAudio(clip.id)], [['Their snake guy limps'], 'data:audio/mp4;base64,Q0xJUA==']);

  // And on another device it opens, with an empty to-do list.
  await clear();
  await archive.importPack(file);
  assert.deepEqual((await loadEvent('e1'))!.checklist, []);
  assert.equal((await archive.loadPack('e1'))!.matches.length, 1);
  assert.equal(await get('gamenotes:index').then((l) => l?.length ?? 0), 0);
});

test('what I wrote about my own event stays when a newer copy of its layout comes in a file', async () => {
  await noted();
  const theirs = { ...(await loadLayout('f1'))!, updatedAt: Date.now() + 60_000, event: { name: 'Test Open 2027', place: 'Waco, TX' }, bunkers: [] };
  await archive.importPack(JSON.stringify({ dodgyArchive: 1, packedAt: 2, event: { id: 'e2', name: 'Test Open 2027', status: 'closed', createdAt: 1, updatedAt: 1, layoutIds: ['f1'], checklist: [] }, layouts: [theirs], breakouts: {}, matches: [] }));
  const l = (await loadLayout('f1'))!;
  assert.deepEqual([l.event!.place, l.event!.notes], ['Waco, TX', PRIVATE]);
});
