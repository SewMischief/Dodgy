// Scouting on a device that's out of room: nothing is lost while Dodgy stays open, and it says "Not saved" until all of it is in.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { fullAfter, newVersion, roomAgain } from '../../scripts/test-device.mjs';
import type { Breakout, Match } from './types';

const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
globalThis.document = doc as unknown as Document;
const { clear, get, set } = await import('idb-keyval');
const { isUnsaved, keep, lateEntries } = await import('./unsaved.ts');
const { addBreakouts, deleteMatch, keepMatch, keepPrefs, listMatches, loadBreakouts, loadMatch, loadPrefs, saveBreakouts, saveMatch, savePrefs } = await import('./store.ts');
const { addNote, clearAudio, clipAudio, deleteGameNotes, listNotes, packNotes, patchNote } = await import('./gameNotesStore.ts');
const { loadMine, saveMine } = await import('./myNames.ts');
const { holdUpdates, startUpdates } = await import('../lib/update.ts');
const { backupFile, readBackup, restoreBackup } = await import('../lib/backup.ts');

const game = (label: string, id = 'g') => ({ id, key: id, tournamentId: 't', teamA: 'a', teamB: 'b', pitA: 'left', points: [], timeoutsA: 0, timeoutsB: 0, label, createdAt: 1, updatedAt: 1 }) as Match;
/** What's really on the device, whatever still waits. */
const inMatch = (id = 'g') => get<Match>('track:match:' + id);
const inNotes = async () => (await get('gamenotes:index')) ?? [];
const clip = { matchId: 'g', pointId: 'p', phase: 0, beat: 1, kind: 'clip', at: 1 } as const;

/** Long enough for every save that's under way to land or fail. */
const settle = () => new Promise((done) => setTimeout(done, 60));
/** Dodgy comes back on screen, as after making room in Photos. */
const comeBack = async () => {
  doc.dispatchEvent(new Event('visibilitychange'));
  await settle();
};

beforeEach(async () => {
  roomAgain();
  await comeBack();
  assert.equal(isUnsaved(), false, 'nothing is left from the test before');
  await clear();
});
// When the last one fails, what still waits would be tried again for good, and the run would never end.
after(roomAgain);

test('a game there’s no room for waits, reads as if it were saved, and goes in once there’s room', async () => {
  assert.equal(await keepMatch(game('first')), true);
  assert.equal(isUnsaved(), false);
  fullAfter(0);
  assert.equal(await keepMatch({ ...game('second'), points: [{ done: true, winner: 'A' }] } as unknown as Match), false);
  assert.equal(isUnsaved(), true);
  assert.equal((await inMatch())!.label, 'first', 'it really isn’t in');
  assert.equal((await loadMatch('g'))!.label, 'second');
  assert.deepEqual((await listMatches()).map((m) => [m.id, m.scoreA]), [['g', 1]], 'lists have it once, with its score');
  await comeBack();
  assert.equal(isUnsaved(), true, 'still no room');
  roomAgain();
  await comeBack();
  assert.equal(isUnsaved(), false);
  assert.equal((await inMatch())!.label, 'second');
  assert.equal((await get('track:matches'))[0].scoreA, 1);
});

test('it’s tried again without a touch', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  fullAfter(0, 1);
  await keepMatch(game('waits'));
  assert.equal(isUnsaved(), true);
  t.mock.timers.tick(5000);
  t.mock.timers.reset();
  await settle();
  assert.deepEqual([isUnsaved(), (await inMatch())?.label], [false, 'waits']);
});

test('only the newest of a game goes in, and nothing older comes back over it', async () => {
  fullAfter(0);
  await keepMatch(game('one'));
  await keepMatch(game('two'));
  roomAgain();
  await comeBack();
  assert.equal((await inMatch())!.label, 'two');

  fullAfter(0, 1);
  await keepMatch(game('three'));
  assert.equal(await keepMatch(game('four')), true);
  assert.equal(isUnsaved(), false);
  await comeBack();
  assert.equal((await inMatch())!.label, 'four');
});

test('a tap while an older one is tried again isn’t lost', async () => {
  fullAfter(0);
  await keepMatch(game('one'));
  roomAgain();
  doc.dispatchEvent(new Event('visibilitychange'));
  const two = keepMatch(game('two'));
  assert.equal((await loadMatch('g'))!.label, 'two');
  assert.equal(await two, true);
  await settle();
  assert.deepEqual([isUnsaved(), (await inMatch())!.label], [false, 'two']);
});

test('a newer one that doesn’t fit isn’t dropped when an older one lands, and it says so all along', async () => {
  fullAfter(0);
  await keepMatch(game('one'));
  // Two games saved at once are four writes, and only three of them fit: the first game's go in, the second's don't.
  fullAfter(3);
  const two = keepMatch(game('two'));
  assert.equal(isUnsaved(), true, 'it isn’t in yet');
  const three = keepMatch(game('three'));
  assert.deepEqual([await two, await three, isUnsaved()], [true, false, true]);
  assert.deepEqual([(await inMatch())!.label, (await loadMatch('g'))!.label], ['two', 'three']);
  fullAfter(3);
  const elsewhere = saveMatch(game('settled in Review'));
  const four = keepMatch(game('four'));
  await elsewhere;
  assert.deepEqual([await four, (await loadMatch('g'))!.label], [false, 'four']);
  roomAgain();
  await comeBack();
  assert.deepEqual([isUnsaved(), (await inMatch())!.label], [false, 'four']);
});

test('once something gets in, the rest is tried right away, and nothing older goes in over it', async () => {
  const both = async () => [isUnsaved(), (await inMatch('g1'))?.label, (await inMatch('g2'))?.label];
  fullAfter(0);
  await keepMatch(game('one', 'g1'));
  await keepMatch(game('old', 'g2'));
  roomAgain();
  await keepMatch(game('new', 'g2'));
  await settle();
  assert.deepEqual(await both(), [false, 'one', 'new']);

  fullAfter(0);
  await keepMatch(game('two', 'g1'));
  await keepMatch(game('older', 'g2'));
  roomAgain();
  doc.dispatchEvent(new Event('visibilitychange'));
  await keepMatch(game('newer', 'g2'));
  await settle();
  assert.deepEqual(await both(), [false, 'two', 'newer']);
});

test('each is tried once at a time, and one that takes long doesn’t end the trying', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const now = () => new Promise(setImmediate);
  let [full, tries] = [true, 0];
  let end = (_fits: boolean) => {};
  const big = async () => {
    tries++;
    if (full) throw new Error('Full');
  };
  const slow = () => (tries++, new Promise<void>((yes, no) => void (end = (fits) => (fits ? yes() : no(new Error('Full'))))));
  await keep('big', 1, big);
  const first = keep('slow', 1, slow);
  end(false);
  await first;
  tries = 0;
  t.mock.timers.tick(5000);
  await now();
  // Five seconds on, the slow one is still at it. Then it fits.
  t.mock.timers.tick(5000);
  await now();
  assert.equal(tries, 2, 'nothing is tried twice at once');
  end(true);
  await now();
  full = false;
  t.mock.timers.tick(5000);
  await now();
  assert.deepEqual([tries, isUnsaved()], [3, false]);
});

test('what changes the game elsewhere meanwhile isn’t undone', async () => {
  fullAfter(0);
  await keepMatch(game('waits'));
  roomAgain();
  await saveMatch({ ...(await loadMatch('g'))!, label: 'settled in Review' });
  assert.equal(isUnsaved(), false);
  await comeBack();
  assert.equal((await inMatch())!.label, 'settled in Review');
});

test('an older one isn’t tried again over a newer one from elsewhere that’s on its way in', async () => {
  fullAfter(0);
  await keepMatch(game('waits'));
  roomAgain();
  const elsewhere = saveMatch(game('settled in Review'));
  await comeBack();
  await elsewhere;
  assert.deepEqual([isUnsaved(), (await inMatch())!.label], [false, 'settled in Review']);
  // If the newer one doesn't fit after all, the older one still waits.
  fullAfter(0);
  await keepMatch(game('waits again'));
  await Promise.all([assert.rejects(saveMatch(game('doesn’t fit'))), comeBack()]);
  assert.equal(isUnsaved(), true);
  roomAgain();
  await comeBack();
  assert.deepEqual([isUnsaved(), (await inMatch())!.label], [false, 'waits again']);
});

test('a game that gets in just as another is deleted stays in the list', async () => {
  await keepMatch(game('one', 'g1'));
  fullAfter(0);
  await keepMatch(game('two', 'g2'));
  roomAgain();
  const { get: read } = IDBObjectStore.prototype;
  IDBObjectStore.prototype.get = function (key) {
    IDBObjectStore.prototype.get = read;
    doc.dispatchEvent(new Event('visibilitychange'));
    return read.call(this, key);
  };
  await deleteMatch('g1');
  await settle();
  assert.deepEqual([isUnsaved(), (await get('track:matches')).map((m: Match) => m.id)], [false, ['g2']]);
});

test('a game deleted meanwhile stays deleted, with its notes', async () => {
  await keepMatch(game('was here'));
  fullAfter(0);
  await keepMatch(game('waits'));
  await addNote(clip, 'data:audio/mp4;base64,AA');
  roomAgain();
  await deleteMatch('g');
  await deleteGameNotes(['g']);
  assert.equal(isUnsaved(), false);
  await comeBack();
  assert.deepEqual([await loadMatch('g'), await listMatches(), await listNotes()], [undefined, [], []]);
});

test('two games at once both stay in the list', async () => {
  fullAfter(0);
  await keepMatch(game('one', 'g1'));
  roomAgain();
  doc.dispatchEvent(new Event('visibilitychange'));
  await saveMatch(game('two', 'g2'));
  await settle();
  assert.deepEqual((await listMatches()).map((m) => m.id).sort(), ['g1', 'g2']);
});

test('a recording waits with its sound, and what’s heard in it', async () => {
  fullAfter(0);
  const n = await addNote({ ...clip, check: {} }, 'data:audio/mp4;base64,AA');
  await patchNote(n.id, { heard: 'Holland out' });
  assert.equal(isUnsaved(), true);
  assert.deepEqual(await inNotes(), []);
  assert.deepEqual((await listNotes()).map((x) => [x.id, x.heard, x.check]), [[n.id, 'Holland out', {}]]);
  assert.equal(await clipAudio(n.id), 'data:audio/mp4;base64,AA');
  roomAgain();
  await comeBack();
  assert.equal(isUnsaved(), false);
  assert.deepEqual(await inNotes(), [{ ...n, heard: 'Holland out' }]);
  assert.equal(await get('gamenotes:clip:' + n.id), 'data:audio/mp4;base64,AA');
});

test('a game backed up meanwhile has its recording, and one cleared to make room stays cleared', async () => {
  const saved = await addNote(clip, 'data:audio/mp4;base64,AA');
  fullAfter(0);
  const n = await addNote({ ...clip, text: 'Holland out' }, 'data:audio/mp4;base64,BB');
  assert.deepEqual((await packNotes(['g'])).map((x) => [x.note.id, x.audio]), [[saved.id, 'data:audio/mp4;base64,AA'], [n.id, 'data:audio/mp4;base64,BB']]);
  // Its note doesn't fit until the other sound is gone.
  fullAfter(0, 1);
  await clearAudio([saved.id, n.id]);
  await comeBack();
  assert.deepEqual((await inNotes()).map((x: { text?: string; cleared?: boolean }) => [x.text, x.cleared]), [[undefined, true], ['Holland out', true]]);
  assert.deepEqual([await clipAudio(saved.id), await clipAudio(n.id)], [undefined, undefined]);
});

test('a backup of everything made meanwhile has all of it', async () => {
  await keepMatch(game('in', 'g1'));
  const old = await addNote({ ...clip, matchId: 'g1' }, 'data:audio/mp4;base64,OLD');
  await saveBreakouts('field', [{ id: 'mine', layoutId: 'field', name: 'mine', slots: [], updatedAt: 1 } as Breakout]);
  fullAfter(0);
  await keepMatch(game('waits', 'g2'));
  await keepMatch(game('changed', 'g1'));
  const n = await addNote({ ...clip, matchId: 'g2', check: {} }, 'data:audio/mp4;base64,NEW');
  await patchNote(old.id, { heard: 'Holland out' });
  await addBreakouts('field', [{ id: 'theirs', layoutId: 'field', name: 'theirs', slots: [], updatedAt: 1 } as Breakout]);
  await keepPrefs({ staff: ['Sam'] } as never);
  const text = await (await backupFile({ late: await lateEntries() })).text();
  roomAgain();
  await comeBack();
  await clear();
  await restoreBackup(readBackup(text).file);
  assert.deepEqual((await listMatches()).map((m) => m.id).sort(), ['g1', 'g2']);
  assert.deepEqual([(await loadMatch('g1'))!.label, (await loadMatch('g2'))!.label], ['changed', 'waits']);
  assert.deepEqual((await listNotes()).map((x) => [x.id, x.heard, x.check]), [[old.id, 'Holland out', undefined], [n.id, undefined, {}]]);
  assert.deepEqual([await clipAudio(old.id), await clipAudio(n.id)], ['data:audio/mp4;base64,OLD', 'data:audio/mp4;base64,NEW']);
  assert.deepEqual((await loadBreakouts('field')).map((b) => b.id), ['mine', 'theirs']);
  assert.deepEqual((await loadPrefs()).staff, ['Sam']);
});

test('so does a change to a note that’s in', async () => {
  const [n, other] = [await addNote({ ...clip, check: {} }), await addNote(clip)];
  fullAfter(0);
  await patchNote(n.id, { text: 'Holland out' });
  await patchNote(n.id, { check: undefined });
  assert.deepEqual((await listNotes()).map((x) => [x.id, x.text, x.check]), [[n.id, 'Holland out', undefined], [other.id, undefined, undefined]]);
  assert.deepEqual((await inNotes())[0], n);
  roomAgain();
  await comeBack();
  assert.deepEqual((await inNotes()).map((x: { text?: string; check?: object }) => [x.text, x.check]), [['Holland out', undefined], [undefined, undefined]]);
});

test('what fits goes in, and it’s still not all saved', async () => {
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...a) {
    if (typeof a[0] !== 'string') return put.apply(this, a);
    this.transaction.abort();
    throw new DOMException('Full', 'QuotaExceededError');
  };
  await addNote(clip, 'a long sound');
  assert.equal(await keepMatch(game('small')), true);
  assert.equal((await inMatch())!.label, 'small');
  assert.equal(isUnsaved(), true, 'the sound isn’t in');
  IDBObjectStore.prototype.put = put;
  await comeBack();
  assert.equal(isUnsaved(), false);
  assert.equal((await inNotes()).length, 1);
});

test('breakouts, settings, and a scout’s own bunker names wait too', async () => {
  const b = (id: string) => ({ id, layoutId: 'l', name: id, slots: [], updatedAt: 1 }) as Breakout;
  await set('track:breakouts:l', [b('old')]);
  fullAfter(0);
  await addBreakouts('l', [b('new')]);
  await keepPrefs({ staff: [], hideNames: true });
  const real = localStorage.setItem;
  localStorage.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  await saveMine('l', { b1: 'Porch' });
  assert.equal(isUnsaved(), true);
  assert.deepEqual([(await loadPrefs()).hideNames, loadMine('l')], [true, { b1: 'Porch' }]);
  roomAgain();
  localStorage.setItem = real;
  // One of them changed elsewhere before Dodgy came back to it.
  await savePrefs({ staff: [], hideNames: true, highContrast: true });
  await comeBack();
  assert.equal(isUnsaved(), false);
  assert.deepEqual((await loadBreakouts('l')).map((x) => x.id), ['old', 'new']);
  assert.equal((await get('track:prefs')).highContrast, true);
  assert.deepEqual(loadMine('l'), { b1: 'Porch' });
});

test('a new version of Dodgy waits until it’s all saved', async () => {
  startUpdates();
  holdUpdates(false);
  newVersion.arrive();
  const putAway = () => {
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    doc.visibilityState = 'visible';
    return newVersion.restarts;
  };
  fullAfter(0);
  await keepMatch(game('waits'));
  assert.equal(putAway(), 0);
  await settle();
  roomAgain();
  await comeBack();
  assert.equal(putAway(), 1);
});
