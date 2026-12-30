import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newVersion } from '../../scripts/test-device.mjs';

const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
globalThis.document = doc as unknown as Document;
const { holdUpdates, startUpdates, updateNow } = await import('./update.ts');
const { wouldLose } = await import('./wouldLose.ts');
const { addSlide, clearSlides } = await import('../slides/store.ts');

startUpdates();
holdUpdates(false);
newVersion.arrive();

/** Another app, or the lock button. Returns how often the app restarted by then. */
const putAway = () => {
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  doc.visibilityState = 'visible';
  return newVersion.restarts;
};
beforeEach(() => void (newVersion.restarts = 0));

test('a new version goes in the next time the app is put away, and waits for a Live event', () => {
  assert.equal(putAway(), 1);
  holdUpdates(true);
  assert.equal(putAway(), 1);
  holdUpdates(false);
  assert.equal(putAway(), 2);
});

// Field Day check (Dec 29): a match was gone after a look at another app.
test('a match in Play is never restarted: the new version waits until Play is closed', () => {
  wouldLose('match', true);
  assert.equal(putAway(), 0);
  assert.equal(putAway(), 0);
  wouldLose('match', false);
  assert.equal(putAway(), 1);
});

// scripts/e2e/newversion.mjs tries both for real. This catches either one being dropped.
test('Play, and a game open in Scout, both hold it back', () => {
  for (const page of ['../play/PlayGame.tsx', '../track/MatchScreen.tsx']) assert.match(readFileSync(new URL(page, import.meta.url), 'utf8'), /^ {2}useKeep\('/m, page);
});

test('slides not sent yet are kept too', () => {
  addSlide(new Blob(['x']), 'field');
  assert.equal(putAway(), 0);
  clearSlides();
  assert.equal(putAway(), 1);
});

test('a tap on Update restarts, but not while something isn’t saved', () => {
  wouldLose('match', true);
  assert.deepEqual([updateNow(), newVersion.restarts], [true, 1], 'an open match is lost on purpose');
  wouldLose('match', false);
  // Something scouted, and a field.
  for (const what of ['unsaved', 'unsaved field']) {
    wouldLose(what, true);
    assert.deepEqual([updateNow(), newVersion.restarts], [false, 1], what);
    wouldLose(what, false);
  }
  assert.deepEqual([updateNow(), newVersion.restarts], [true, 2]);
});
