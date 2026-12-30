import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fullAfter, roomAgain } from '../../scripts/test-device.mjs';

const { clear, delMany, get, set } = await import('idb-keyval');
const archive = await import('./store.ts');
const { deleteLayout, listLayouts, loadLayout, loadPhoto, saveLayout, savePhoto } = await import('../lib/store.ts');
const { deleteEvent, forgetLayout, listEvents, loadEvent, saveEvent } = await import('../events/store.ts');
const { leadEvent, pickEvent } = await import('../events/pick.ts');
const { deleteMatch, deleteTournament, listMatches, loadBreakouts, loadTournaments, saveBreakouts, saveMatch, saveTournament } = await import('../track/store.ts');
const { addNote, clearAudio, clipAudio, deleteGameNotes, listNotes } = await import('../track/gameNotesStore.ts');
const { cleanupPlan, clipKey } = await import('../track/gameNotes.ts');

beforeEach(() => clear());
afterEach(roomAgain);

const layout = (more = {}) => ({
  id: 'f1', name: 'Cup', createdAt: 1, updatedAt: 5, savedAt: 5, eventId: 'e1',
  bunkers: [{ id: 'w', typeId: 'giantwedge', x: 75, y: 60, rot: 0, orientation: 'lying', over: true }],
  zones: [{ id: 'z', name: 'Snake', points: [1, 1, 9, 1, 9, 9], color: '#5aa2ff' }],
  marks: [{ id: 'run', layer: 'breakout', points: [5, 60, 50, 20], name: 'Snake runner' }],
  notes: [
    { id: 'n1', text: 'Mine only', at: 1, about: { kind: 'bunker', id: 'w', name: 'Center', type: 'giantwedge' } },
    { id: 'n2', text: 'For the team', at: 2, team: true, by: { initials: 'GY' } },
  ],
  backdrop: { photo: 'p1', w: 10, h: 10, x: 75, y: 60, ftPerPx: 1, rot: 0, fade: 0 },
  // Something a later Dodgy adds.
  later: { kept: true },
  ...more,
});
const drawn = { id: 'b1', layoutId: 'f1', name: 'Fifty', slots: [{ label: 'S1', steps: [{ beat: 1, x: 5, y: 60 }] }], updatedAt: 3 };
const event = { id: 'e1', name: 'Cup 2026', status: 'closed', createdAt: 1, updatedAt: 1, layoutIds: ['f1'], checklist: [] };

async function closed(more = {}) {
  await saveLayout(layout(more) as never);
  await savePhoto('p1', 'data:photo');
  await saveBreakouts('f1', [drawn]);
  await saveEvent(event as never);
  await archive.packClosedEvents();
}

/** Closed before v4.08: the layout and its breakouts were only in the pack. */
async function closedBefore(more = {}) {
  await closed(more);
  const { out: _, ...pack } = JSON.parse((await get('archive:e1'))!);
  await set('archive:e1', JSON.stringify(pack));
  await delMany(['layout:f1', 'track:breakouts:f1']);
  await set('layouts:index', []);
}

test('closing keeps the layout, its photo, and its breakouts where they were', async () => {
  await closed();
  assert.deepEqual(await loadLayout('f1'), layout());
  assert.deepEqual((await loadBreakouts('f1')).map((b) => b.name), ['From Plan', 'Fifty']);
  assert.equal(await loadPhoto('p1'), 'data:photo');
  assert.ok(await archive.loadPack('e1'));
});

test('what changes on a closed layout is what Reopen, a shared file, and closing again have, with no extra copies', async () => {
  await closed();
  const changed = layout({ name: 'Cup, for fun', bunkers: [], updatedAt: 9 });
  await saveLayout(changed as never);
  await saveBreakouts('f1', []);
  assert.deepEqual(JSON.parse((await archive.packToShare('e1'))!).layouts[0].bunkers, []);
  await archive.reopen('e1');
  assert.deepEqual(await loadLayout('f1'), changed);
  assert.deepEqual((await loadBreakouts('f1')).map((b) => b.name), ['From Plan'], 'a deleted breakout stays deleted');
  assert.equal((await listLayouts()).length, 1);
  await saveEvent(event as never);
  await archive.statusChanged('e1', 'setup', 'closed');
  assert.deepEqual((await archive.loadPack('e1'))!.layouts, [changed]);
  assert.equal((await listLayouts()).length, 1);
});

test('reopening counts as picking it, from the Archive or its own page, though it’s over', async () => {
  const leads = async () => leadEvent(await listEvents())?.id;
  const later = { ...event, id: 'e2', name: 'Next Cup', status: 'setup', layoutIds: [], start: '2999-01-01' };
  for (const reopen of [() => archive.reopen('e1'), async () => {
    await saveEvent({ ...event, start: '2020-01-01', status: 'setup' } as never);
    await archive.statusChanged('e1', 'closed', 'setup');
  }]) {
    await clear();
    localStorage.clear();
    await closed();
    await saveEvent({ ...event, start: '2020-01-01' } as never);
    await saveEvent(later as never);
    pickEvent(later as never);
    assert.equal(await leads(), 'e2');
    await reopen();
    assert.equal(await leads(), 'e1');
  }
});

test('a layout deleted after closing doesn’t come back with Reopen', async () => {
  await closed();
  await deleteLayout('f1');
  await forgetLayout('f1');
  await archive.reopen('e1');
  assert.equal((await listLayouts()).length, 0);
});

test('events closed before v4.08 get their layouts back in Fields, once, and stay closed', async () => {
  await closedBefore();
  await archive.closedLayoutsOut();
  assert.deepEqual(await loadLayout('f1'), layout());
  assert.deepEqual((await loadBreakouts('f1')).map((b) => b.name), ['From Plan', 'Fifty']);
  assert.equal((await loadEvent('e1'))?.status, 'closed');
  assert.ok((await archive.loadPack('e1'))!.out);
  await archive.closedLayoutsOut();
  assert.equal((await listLayouts()).length, 1);
});

test('bringing old layouts back with no room loses nothing, and works the next time', async () => {
  for (const room of [0, 1, 2, 3]) {
    await clear();
    await closedBefore();
    fullAfter(room);
    await assert.rejects(archive.closedLayoutsOut());
    roomAgain();
    assert.deepEqual((await archive.loadPack('e1'))!.layouts, [layout()], `after ${room} writes`);
    await archive.closedLayoutsOut();
    assert.deepEqual(await loadLayout('f1'), layout());
  }
});

test('Reopen brings a layout back exactly: personal notes, an upside-down wedge, everything', async () => {
  await closedBefore();
  await archive.reopen('e1');
  assert.deepEqual(await loadLayout('f1'), layout());
  assert.equal(await loadPhoto('p1'), 'data:photo');
  assert.equal((await loadEvent('e1'))?.status, 'setup');
  assert.equal(await archive.loadPack('e1'), undefined);
});

test('Reopen brings saved breakouts back when Plan has breakout lines too', async () => {
  await closedBefore();
  await archive.reopen('e1');
  assert.deepEqual((await loadBreakouts('f1')).map((b) => b.name), ['From Plan', 'Fifty']);
});

test('a Reopen that runs out of room keeps the archived event, and works the next time', async () => {
  for (const room of [0, 1, 2, 3]) {
    await clear();
    await closedBefore();
    fullAfter(room);
    await assert.rejects(archive.reopen('e1'));
    roomAgain();
    assert.ok(await archive.loadPack('e1'), `still in the Archive after ${room} writes`);
    await archive.reopen('e1');
    assert.deepEqual(await loadLayout('f1'), layout());
    assert.equal((await loadBreakouts('f1')).length, 2);
  }
});

test('changing a closed event’s status that runs out of room leaves it closed', async () => {
  await closedBefore();
  await saveEvent({ ...event, status: 'setup' } as never);
  fullAfter(0, 1);
  await assert.rejects(archive.statusChanged('e1', 'closed', 'setup'));
  roomAgain();
  assert.ok(await archive.loadPack('e1'));
  assert.equal((await archive.listArchive()).length, 1);
  assert.equal((await loadEvent('e1'))?.status, 'closed');
});

test('Reopen over a copy that came in while it was closed keeps the notes, and both drawings when they differ', async () => {
  await closedBefore();
  // A staff file brings the same layout, without personal notes.
  await saveLayout(layout({ notes: [layout().notes[1]] }) as never);
  await archive.reopen('e1');
  assert.deepEqual((await loadLayout('f1'))!.notes!.map((n) => n.id).sort(), ['n1', 'n2']);

  await clear();
  await closedBefore();
  await saveLayout(layout({ notes: [], updatedAt: 9, bunkers: [] }) as never);
  await archive.reopen('e1');
  const now = (await loadLayout('f1'))!;
  assert.equal(now.bunkers.length, 0, 'the newer one stays');
  assert.deepEqual(now.notes!.map((n) => n.id), ['n1', 'n2']);
  const other = (await listLayouts()).find((l) => l.id !== 'f1')!;
  assert.equal(other.name, 'Cup (from the Archive)');
  assert.deepEqual((await loadLayout(other.id))!.bunkers, layout().bunkers);
});

test('Reopen over an older copy with other lines keeps those lines too', async () => {
  await closedBefore();
  const theirs = [{ id: 'run', layer: 'breakout', points: [5, 60, 30, 90], name: 'Dorito runner' }];
  await saveLayout(layout({ notes: [], updatedAt: 3, marks: theirs }) as never);
  await archive.reopen('e1');
  assert.deepEqual((await loadLayout('f1'))!.marks, layout().marks, 'the newer one keeps its place');
  const other = (await listLayouts()).find((l) => l.id !== 'f1')!;
  assert.equal(other.name, 'Cup (from a file)');
  assert.deepEqual((await loadLayout(other.id))!.marks, theirs);
});

test('after a Reopen, voice clips aren’t called safe in a Close out any more', async () => {
  const note = { id: 'c1', kind: 'clip', matchId: 'm1', pointId: 'x', phase: 0, beat: 0, at: 1, bytes: 9 };
  await set('track:tournaments', [{ id: 't1', name: 'Cup', teams: [], createdAt: 1, updatedAt: 1 }]);
  await set('track:matches', [{ id: 'm1', tournamentId: 't1', v: 2, createdAt: 1 }]);
  await set('track:match:m1', { id: 'm1', key: 'k', tournamentId: 't1', teamA: 'a', teamB: 'b', points: [], createdAt: 1, updatedAt: 1 });
  await set('gamenotes:index', [note]);
  await set(clipKey('c1'), 'data:audio/mp4;base64,AA');
  await saveEvent({ ...event, layoutIds: [], tournamentId: 't1' } as never);
  await archive.packClosedEvents();
  assert.equal(cleanupPlan(await listNotes()).free.length, 1);
  await archive.reopen('e1');
  assert.equal(await clipAudio('c1'), 'data:audio/mp4;base64,AA');
  assert.deepEqual([cleanupPlan(await listNotes()).free.length, cleanupPlan(await listNotes()).ask.length], [0, 1]);
});

test('Copy as new event keeps the wedge upside down, and deleting the copy keeps the archived photo', async () => {
  await closed();
  const ev = (await archive.copyAsNew('e1', []))!;
  const copy = (await loadLayout(ev.layoutIds[0]))!;
  assert.equal(copy.bunkers[0].over, true);
  assert.deepEqual(copy.notes, []);
  await deleteLayout(copy.id);
  await archive.reopen('e1');
  assert.equal(await loadPhoto('p1'), 'data:photo');
});

test('importing an archive file for an event already in the Archive adds to it and takes nothing out', async () => {
  await closed();
  const theirs = JSON.parse((await archive.packToShare('e1'))!);
  theirs.layouts = [{ ...theirs.layouts[0], bunkers: [] }, { ...layout(), id: 'f2', name: 'Second' }];
  theirs.breakouts = { f1: [{ ...drawn, id: 'b2', name: 'Theirs' }] };
  await archive.importPack(JSON.stringify(theirs));
  const p = (await archive.loadPack('e1'))!;
  assert.deepEqual(p.layouts[0], layout());
  assert.deepEqual(p.layouts.map((l) => l.id), ['f1', 'f2']);
  assert.ok(await loadLayout('f2'), 'and its layouts are in Fields');
  assert.deepEqual((await loadEvent('e1'))!.layoutIds, ['f1', 'f2']);
  assert.deepEqual(p.breakouts.f1.filter((b) => !b.id.startsWith('plan:')).map((b) => b.name), ['Fifty', 'Theirs']);
  assert.ok(await get('archive:e1'));
});

test('a shared archive file leaves out notes that are just for you, and Reopen still brings them back', async () => {
  await closed();
  const file = (await archive.packToShare('e1'))!;
  assert.ok(file.includes('For the team') && !file.includes('Mine only'));
  await archive.reopen('e1');
  assert.deepEqual((await loadLayout('f1'))!.notes, layout().notes);
});

test('a file of a closed event that’s still open here keeps everything it has', async () => {
  await closed();
  const file = JSON.parse((await archive.packToShare('e1'))!);
  assert.ok(file.out);
  file.layouts = [{ ...file.layouts[0], bunkers: [] }, { ...layout(), id: 'f2', name: 'Second' }];
  await clear();
  await saveLayout(layout() as never);
  await saveEvent({ ...event, status: 'setup' } as never);
  await archive.importPack(JSON.stringify(file));
  assert.deepEqual((await loadLayout('f1'))!.bunkers, layout().bunkers, 'the open event keeps its own');
  assert.deepEqual((await archive.loadPack('e1'))!.layouts.map((l) => [l.id, l.bunkers.length]), [['f1', 0], ['f2', 1]]);
});

test('one damaged pack doesn’t keep the other closed events’ layouts away', async () => {
  await closedBefore();
  await set('archive:bad', '{broken');
  await set('archive:index', [{ id: 'bad', name: 'Bad', start: '2030-01-01' }, ...(await archive.listArchive())]);
  await assert.rejects(archive.closedLayoutsOut());
  assert.deepEqual(await loadLayout('f1'), layout());
});

test('a deleted closed event’s layout stays in the Archive', async () => {
  await closedBefore();
  await deleteEvent('e1');
  await archive.closedLayoutsOut();
  assert.equal((await listLayouts()).length, 0);
  assert.equal((await archive.loadPack('e1'))!.layouts.length, 1);
});

// ---- What's scouted after it closed ------------------------------------------------------------

const person = (id: string, name: string) => ({ id, name, number: '7' });
const cup = (more = {}) => ({
  id: 't1', name: 'Cup 2026', createdAt: 1, updatedAt: 1,
  teams: [{ id: 'us', name: 'Seattle Uprising', ours: true, players: [person('ann', 'Ann'), person('bo', 'Bo')] }, { id: 'heat', name: 'Heat', players: [person('dee', 'Dee')] }],
  games: [{ round: 'Prelims', a: 'us', b: 'heat', sa: 4, sb: 2 }, { round: 'Prelims', a: 'heat', b: 'us', sa: 5, sb: 1 }, { round: 'Prelims', a: 'us', b: 'heat', sa: 0, sb: 0, upcoming: true }],
  ...more,
});
const game = (id: string, more = {}) => ({
  id, key: id, tournamentId: 't1', teamA: 'us', teamB: 'heat', pitA: 'left', timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1,
  points: [{ id: 'p' + id, sideA: 'left', lineupA: ['ann', 'bo'], lineupB: ['dee'], beats: [1, 0, 0], done: true, winner: 'A', events: [] }],
  ...more,
});
/** A closed event with one scouted game, m1. */
async function played(more = {}) {
  await saveTournament(cup(more) as never);
  await saveMatch(game('m1') as never);
  await saveEvent({ ...event, layoutIds: [], tournamentId: 't1' } as never);
  await archive.packClosedEvents();
}
const sent = async () => JSON.parse((await archive.packToShare('e1'))!);
const ids = (list: Array<{ id: string }>) => list.map((x) => x.id).sort();

test('a log that comes in after closing is in the Archive’s list and its shared file', async () => {
  await played();
  await saveMatch(game('m2', { staffName: 'Bo', imported: true }) as never);
  await saveMatch(game('other', { tournamentId: 't2' }) as never);
  assert.deepEqual(ids((await sent()).matches), ['m1', 'm2']);
  assert.equal((await archive.listArchive())[0].matches, 2);
});

test('so is what changed in its games, rosters, and scores', async () => {
  await played();
  await saveMatch(game('m1', { label: 'Friday' }) as never);
  const t = cup();
  await saveTournament({ ...t, games: [...t.games.slice(0, 2), { ...t.games[2], sa: 3, sb: 3, upcoming: undefined }] } as never);
  const file = await sent();
  assert.deepEqual([file.matches[0].label, file.tournament.games[2].sa], ['Friday', 3]);
  const [row] = await archive.listArchive();
  assert.deepEqual([row.record, row.games], ['1–1–1', 3], 'a tie is a tie, and a game with no score isn’t one');
});

test('only games with a score count as scores', async () => {
  await played();
  const [row] = await archive.listArchive();
  assert.deepEqual([row.record, row.games, row.teams], ['1–1', 2, 2]);
});

test('a game deleted while it’s closed doesn’t come back with Reopen, or its notes', async () => {
  await saveMatch(game('m2') as never);
  const kept = await addNote({ kind: 'text', matchId: 'm1', pointId: 'p', phase: 0, beat: 0, at: 1, text: 'Kept' });
  await addNote({ kind: 'text', matchId: 'm2', pointId: 'p', phase: 0, beat: 0, at: 2, text: 'Gone' });
  await played();
  await deleteMatch('m2');
  await deleteGameNotes(['m2']);
  assert.deepEqual(ids((await sent()).matches), ['m1']);
  await archive.reopen('e1');
  assert.deepEqual(ids(await listMatches()), ['m1']);
  assert.deepEqual(ids(await listNotes()), [kept.id]);
});

test('a tournament deleted while it’s closed comes back with Reopen, and everyone scouted since keeps their name', async () => {
  await played();
  const t = cup();
  await saveTournament({ ...t, teams: [t.teams[0], { ...t.teams[1], players: [person('dee', 'Dee'), person('eve', 'Eve')] }] } as never);
  await saveMatch(game('m2') as never);
  await deleteTournament('t1');
  assert.deepEqual(await loadTournaments(), []);
  const file = await sent();
  assert.deepEqual([file.matches.length, file.tournament.teams.length, file.tournament.past[0].players.map((p: { name: string }) => p.name)], [2, 2, ['Eve']]);
  await archive.reopen('e1');
  const [back] = await loadTournaments();
  assert.deepEqual([back.teams.map((x) => x.players.length), back.past?.map((x) => x.players.map((p) => p.name))], [[2, 1], [['Eve']]]);
  assert.equal(back.games?.length, 3);
});

test('who was taken off comes along in the Archive’s file, for the games they’re in', async () => {
  await played();
  const t = cup();
  await saveTournament({ ...t, teams: [{ ...t.teams[0], players: [t.teams[0].players[0]] }, t.teams[1]] } as never);
  const file = JSON.stringify(await sent());
  await clear();
  await archive.importPack(file);
  const [there] = await loadTournaments();
  assert.deepEqual([there.teams[0].players.map((p) => p.name), there.past?.[0].players.map((p) => p.name)], [['Ann'], ['Bo']]);
  // Damaged, or marked as a deleted one: neither can hide a tournament or crash a screen.
  await clear();
  await archive.importPack(JSON.stringify({ ...JSON.parse(file), tournament: { ...cup(), gone: true, past: [5, { id: 'x' }, { id: 'y', name: 'Odd', players: 'none' }] } }));
  assert.deepEqual((await loadTournaments()).map((x) => [x.gone, x.past]), [[undefined, [{ id: 'y', name: 'Odd', players: [] }]]]);
});

const clip = { kind: 'clip', pointId: 'p', phase: 0, beat: 0, at: 1, bytes: 9 } as const;

test('a voice clip is in the pack also when it was made after closing, or its audio was cleared from the device', async () => {
  const [first, spare] = [await addNote({ ...clip, matchId: 'm1' }, 'data:audio/mp4;base64,AA'), await addNote({ ...clip, matchId: 'm1' }, 'data:audio/mp4;base64,BB')];
  await played();
  await clearAudio([first.id]);
  await addNote({ ...clip, matchId: 'm1', at: 5 }, 'data:audio/mp4;base64,CC');
  assert.deepEqual((await archive.loadPack('e1'))!.notes!.map((n) => n.audio?.slice(-2)), ['AA', 'BB', 'CC']);
  await archive.reopen('e1');
  assert.deepEqual([await clipAudio(first.id), await clipAudio(spare.id)].map((a) => a?.slice(-2)), ['AA', 'BB']);
});

test('a clip the device lost comes back with Reopen, even one nobody cleared', async () => {
  const note = await addNote({ ...clip, matchId: 'm1' }, 'data:audio/mp4;base64,AA');
  await played();
  // Put back from a backup made without recordings: the note is there, and its audio isn't.
  await delMany([clipKey(note.id)]);
  await archive.reopen('e1');
  assert.equal(await clipAudio(note.id), 'data:audio/mp4;base64,AA');
});
