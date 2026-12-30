import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { fullAfter, roomAgain } from '../../scripts/test-device.mjs';

globalThis.window = new EventTarget() as unknown as Window & typeof globalThis;
const { set, update } = await import('idb-keyval');
const { failWords, NOT_SAVED, notSaved, onNotSaved } = await import('./notSaved.ts');
const { wouldLose } = await import('./wouldLose.ts');

/** What it failed with. */
const failing = (save: Promise<unknown>) => save.then(() => assert.fail('it went in'), (e: unknown) => e);
/** A full iPhone or iPad: the put itself fails, a moment after it's asked for. */
const fullPhone = () => void (IDBObjectStore.prototype.put = IDBObjectStore.prototype.add);
afterEach(roomAgain);

/** Every error nobody catches ends up here in the browser. */
const uncaught = (reason: unknown) => window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));

test('a save there’s no room for is known for what it is, on every device', async () => {
  await set('list', 'old');
  fullPhone();
  // idb-keyval asks why before the device has said, so there is no reason.
  assert.deepEqual([await failing(set('list', 'new')), await failing(update('list', () => 'new'))], [null, null]);
  assert.equal(notSaved(null), true);
  roomAgain();
  fullAfter(0);
  assert.equal(notSaved(await failing(set('list', 'new'))), true);
  // The disk fills up as the save is finishing: on an iPhone or iPad, then on Android or a computer.
  assert.equal(notSaved(new DOMException('Unable to commit SQLite transaction in database backend', 'UnknownError')), true);
  assert.equal(notSaved(new DOMException('Internal error committing transaction.', 'UnknownError')), true);
});

const OTHERS = [
  new TypeError('undefined is not an object'),
  new TypeError('Load failed'),
  new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError'),
  new DOMException('Share canceled', 'AbortError'),
  new DOMException('The object can not be cloned.', 'DataCloneError'),
  new Event('error'),
  'a word',
  undefined,
];

test('a save nobody checked says it isn’t saved, and no other error is blamed on the device', () => {
  const said: string[] = [];
  const stop = onNotSaved((t) => said.push(t));
  for (const e of OTHERS) uncaught(e);
  assert.deepEqual(said, []);
  uncaught(null);
  uncaught(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
  assert.deepEqual(said, [NOT_SAVED, NOT_SAVED]);
  // An open field that isn't saved says so for as long as it isn't, so it isn't said twice.
  wouldLose('unsaved field', true);
  uncaught(null);
  wouldLose('unsaved field', false);
  assert.equal(said.length, 2);
  stop();
  uncaught(null);
  assert.equal(said.length, 2);
});

test('bringing in a file with no room says that, and a file that can’t be read still says why', () => {
  assert.equal(failWords(null, 'Could not read that file.'), NOT_SAVED);
  assert.equal(failWords(new DOMException('The quota has been exceeded.', 'QuotaExceededError'), 'Could not read that file.'), NOT_SAVED);
  assert.equal(failWords(new Error('That file is not a Dodgy file.'), 'Could not read that file.'), 'That file is not a Dodgy file.');
  assert.equal(failWords('?', 'Could not read that file.'), 'Could not read that file.');
});
