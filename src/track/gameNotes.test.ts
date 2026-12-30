import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachKind, cleanNotes, cleanupPlan, clipBytes, clipKey, notesFor, pickMime, toCheck, withoutClips, type GameNote } from './gameNotes.ts';

const n = (id: string, o: Partial<GameNote> = {}): GameNote => ({ id, kind: 'clip', matchId: 'm', pointId: 'p1', phase: 0, beat: 1, at: 1, bytes: 100, ...o });

test('Safari records mp4, Android Chrome webm', () => {
  assert.equal(pickMime((m) => m === 'audio/mp4'), 'audio/mp4');
  assert.equal(pickMime((m) => m.startsWith('audio/webm')), 'audio/webm;codecs=opus');
  assert.equal(pickMime(() => false), undefined);
  assert.equal(pickMime(() => { throw new Error('old browser'); }), undefined);
});

test('notes sit in timeline order for their game and point', () => {
  const all = [n('c', { phase: 1, beat: 1 }), n('a', { beat: 2 }), n('b', { beat: 2, at: 0 }), n('x', { matchId: 'other' }), n('y', { pointId: 'p2' })];
  assert.deepEqual(notesFor(all, 'm', 'p1').map((x) => x.id), ['b', 'a', 'c']);
  assert.equal(notesFor(all, 'm').length, 4);
});

test('notes whose calls were never checked wait again: this game’s, oldest first, with words or a sound to check', () => {
  const all = [
    n('late', { at: 3, kind: 'text', text: 'Smith out', check: {} }),
    n('early', { at: 2, check: { sel: 'A:p1' } }),
    n('checked', { at: 1, text: 'Smith out' }),
    n('other game', { matchId: 'x', check: {} }),
    n('sound cleared', { cleared: true, check: {} }),
    n('heard, then cleared', { at: 4, cleared: true, heard: 'Smith out', check: {} }),
  ];
  assert.deepEqual(toCheck(all, 'm').map((x) => x.id), ['early', 'late', 'heard, then cleared']);
});

test('cleanup frees packed clips, asks about the rest, and never touches pinned ones', () => {
  const all = [n('packed', { packed: true }), n('loose'), n('pinned', { packed: true, pinned: true }), n('gone', { packed: true, cleared: true }), n('words', { kind: 'text', bytes: undefined })];
  const plan = cleanupPlan(all);
  assert.deepEqual(plan.free.map((x) => x.id), ['packed']);
  assert.deepEqual(plan.ask.map((x) => x.id), ['loose']);
  assert.equal(clipBytes(all), 300);
});

test('attached files: text becomes a note, audio a clip, anything else is refused', () => {
  assert.equal(attachKind({ type: 'text/plain', name: 'a.txt' }), 'text');
  assert.equal(attachKind({ type: '', name: 'Memo.M4A' }), 'clip');
  assert.equal(attachKind({ type: 'audio/mpeg', name: 'x' }), 'clip');
  assert.equal(attachKind({ type: 'image/png', name: 'x.png' }), undefined);
});

test('a backup without clips keeps everything but the audio', () => {
  const e: Array<[string, unknown]> = [['gamenotes:index', []], [clipKey('a'), 'data:'], ['layout:1', {}]];
  assert.deepEqual(withoutClips(e).map(([k]) => k), ['gamenotes:index', 'layout:1']);
});

test('notes from a sent file are checked: bad ones dropped, audio must be audio', () => {
  const ok = { note: n('a', { text: 'hi', check: { sel: 'A:p1' } }), audio: 'data:audio/mp4;base64,AAA' };
  const out = cleanNotes([ok, { note: { id: 'b' } }, { note: n('c'), audio: 'data:text/html,<script>' }, 'junk']);
  assert.deepEqual(out.map((x) => x.note.id), ['a', 'c']);
  assert.equal(out[0].audio, ok.audio);
  assert.equal(out[1].audio, undefined);
  assert.equal(out[0].note.packed, true);
  assert.equal(out[0].note.check, undefined, 'calls wait only where they were made');
  assert.deepEqual(cleanNotes('nope'), []);
});
