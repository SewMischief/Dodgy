// What's said in a quick note is on the device before Dodgy says it's writing it down, so closing Dodgy then loses nothing.
import { beforeEach, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { fullAfter, roomAgain, settingsLimit, voice } from '../../scripts/test-device.mjs';
import type { Layout, LayoutNote } from '../lib/types';

/** The open page. A new start gets a new one: nothing of the last start goes on. */
let page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
globalThis.window = globalThis as unknown as Window & typeof globalThis;
Object.defineProperty(globalThis, 'document', { get: () => page });
globalThis.addEventListener = ((...a: Parameters<EventTarget['addEventListener']>) => page.addEventListener(...a)) as typeof addEventListener;
const { clear, keys } = await import('idb-keyval');
const { keepDraft, loadGeneral, saveDraft, saveNote } = await import('./save.ts');
const { keepTalk } = await import('./talk.ts');
const { closeNote, openNote } = await import('./box.ts');
const { loadLayout, saveLayout } = await import('../lib/store.ts');
const { loadTeamFile } = await import('../track/teams.ts');
const { isUnsaved } = await import('../track/unsaved.ts');
await import('./all.ts');

const note = (id: string, text = '') => ({ id, text, at: 1 }) as LayoutNote;
const field = (id: string, ...notes: LayoutNote[]) => saveLayout({ id, name: 'Field', bunkers: [], zones: [], marks: [], notes, updatedAt: 1 } as unknown as Layout);
const words = (list: Array<{ text: string }> = []) => list.map((n) => n.text);
const general = async () => words(await loadGeneral());
const onField = async (id: string) => words((await loadLayout(id))!.notes);
const smiths = async () => words((await loadTeamFile('heat')).players?.smith.notes);
/** Recordings that aren't written down yet. */
const left = async () => (await keys()).filter((k) => String(k).startsWith('notes:talk')).length;
/** A recording is the words themselves here, and that's what's heard in it. */
const say = (note: LayoutNote, words: string, place?: Parameters<typeof keepTalk>[0]['place']) => keepTalk({ note, place, names: [], audio: 'data:audio/mp4;base64,' + btoa(words) });
const hears = async (sound: Blob) => ({ text: await sound.text() });
/** Dodgy is gone before the listening is done. */
const never = () => new Promise<never>(() => {});

const starts = (t: TestContext) => {
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
};
beforeEach(async (t) => {
  closeNote();
  starts(t as TestContext);
  await clear();
  localStorage.clear();
  Object.assign(voice, { here: true, hear: hears });
});

const passes = async (t: TestContext, ms: number) => {
  t.mock.timers.tick(ms);
  for (const end = performance.now() + 25; performance.now() < end; ) await new Promise(setImmediate);
};
/** Dodgy is closed, if it was open, and opened again. */
const opens = (t: TestContext) => {
  starts(t);
  saveDraft();
  return passes(t, 1500);
};
/** Home, another app, or the lock button. Swiping Dodgy away tells the page nothing on an iPhone, so there's nothing to do for that. */
const putAway = (tells = 'visibilitychange') => {
  if (tells === 'visibilitychange') page.visibilityState = 'hidden';
  page.dispatchEvent(new Event(tells));
};
/** Waits for what should come: how long that takes is up to the machine. */
async function soon(want: unknown, now: () => unknown) {
  for (const end = performance.now() + 3000; performance.now() < end && !isDeepStrictEqual(await now(), want); ) await new Promise(setImmediate);
  assert.deepEqual(await now(), want);
}

test('what was said when Dodgy closed is in its note at the next start, after what was typed, and only once', async (t) => {
  await field('f');
  await say(note('g'), 'Bring pods');
  await say(note('f1'), 'Soft here', { layout: 'f' });
  await say(note('p'), 'Goes wide', { team: 'heat', player: 'smith' });
  await passes(t, 0);
  await say(note('g'), 'and paint');
  // Typed while it was still being written down.
  await saveNote(note('f1', 'Watch the gap.'), { layout: 'f' });
  for (let i = 0; i < 2; i++) {
    await opens(t);
    await soon(0, left);
    assert.deepEqual([await general(), await onField('f'), await smiths()], [['Bring pods and paint'], ['Watch the gap. Soft here'], ['Goes wide']]);
  }
});

test('closed after the words went in, and before the recording was removed, they aren’t added again', async (t) => {
  const typed = note('g', 'Bring');
  const { landing } = await say(typed, 'pods');
  await landing('Bring pods');
  await saveNote(note('g', 'Bring pods and paint'));
  await opens(t);
  await soon(0, left);
  assert.deepEqual(await general(), ['Bring pods and paint']);

  // The same when it's the next start that puts them in.
  await say(note('g'), 'too');
  const remove = IDBObjectStore.prototype.delete;
  IDBObjectStore.prototype.delete = (() => {}) as unknown as typeof remove;
  await opens(t);
  await soon(['Bring pods and paint too'], general);
  IDBObjectStore.prototype.delete = remove;
  assert.equal(await left(), 1);
  await opens(t);
  await soon(0, left);
  assert.deepEqual(await general(), ['Bring pods and paint too']);
});

test('closed right after the words went in, and fixed at once at the next start, they aren’t added again', async (t) => {
  const { landing } = await say(note('g'), 'Bring pots');
  await landing('Bring pots');
  await saveNote(note('g', 'Bring pots'));
  let listened = () => {};
  voice.hear = async (sound: Blob) => (await new Promise<void>((done) => (listened = done)), hears(sound));
  await opens(t);
  await saveNote(note('g', 'Bring pods'));
  listened();
  await soon(0, left);
  assert.deepEqual(await general(), ['Bring pods']);
});

test('words that are somewhere in the note already are still added', async (t) => {
  await saveNote(note('g', 'Holland is not in the snake'));
  await say(note('g'), 'no');
  await passes(t, 0);
  await say(note('g'), 'snake');
  await opens(t);
  await soon(0, left);
  assert.deepEqual(await general(), ['Holland is not in the snake no snake']);
});

test('the words go where the note went after talking, and not to a copy of its field', async (t) => {
  await field('f', note('n', 'Soft'));
  await field('copy', note('n', 'Soft'));
  await say(note('n', 'Soft'), 'here', { layout: 'f' });
  await say(note('m', 'Late'), 'on the break', { layout: 'f' });
  await saveNote(note('m', 'Late'), { team: 'heat', player: 'smith' });
  // This one had no words yet, so only the box knew that its place changed.
  await say(note('d'), 'Goes wide', { layout: 'f' });
  keepDraft(note('d'), { team: 'heat', player: 'smith' });
  await opens(t);
  await soon(0, left);
  assert.deepEqual([await onField('f'), await onField('copy')], [['Soft here'], ['Soft']]);
  assert.deepEqual((await smiths()).sort(), ['Goes wide', 'Late on the break']);
});

test('a recording another window writes down meanwhile isn’t written twice, also when its words were changed', async (t) => {
  const { written } = await say(note('g'), 'Bring pots');
  openNote();
  await opens(t);
  await saveNote(note('g', 'Bring pods'));
  await written();
  closeNote();
  await passes(t, 500);
  assert.deepEqual([await general(), await left()], [['Bring pods'], 0]);
});

test('once its words are in, or there were none, a recording is gone', async (t) => {
  const { written } = await say(note('g'), 'Bring pods');
  assert.equal(await left(), 1);
  await written();
  assert.equal(await left(), 0);
  await say(note('g'), ' ');
  await opens(t);
  await soon(0, left);
  assert.deepEqual(await general(), []);
});

test('without the voice on this device, a recording waits for it', async (t) => {
  await say(note('g'), 'Bring pods');
  voice.here = false;
  for (let i = 0; i < 5; i++) await opens(t);
  assert.deepEqual([await left(), await general()], [1, []]);
  voice.here = true;
  await opens(t);
  await soon(['Bring pods'], general);
});

test('quick looks at Dodgy never use a recording up', async (t) => {
  await saveNote(note('g', 'Bring pods.'));
  await say(note('g', 'Bring pods.'), 'and paint');
  let tries = 0;
  voice.hear = () => (tries++, never());
  // Put away each time: the next start listens at once.
  for (let i = 1; i <= 5; i++) {
    await opens(t);
    await soon(i, () => tries);
    putAway(i % 2 ? 'visibilitychange' : 'pagehide');
  }
  // Swiped away, which could be a crash too: after one, the next start listens later.
  for (let i = 0; i < 5; i++) {
    await opens(t);
    await passes(t, 5000);
  }
  assert.deepEqual([tries, await general(), await left()], [6, ['Bring pods.'], 1]);
  voice.hear = hears;
  await opens(t);
  await passes(t, 10000);
  await soon(0, left);
  assert.deepEqual(await general(), ['Bring pods. and paint']);
});

test('put away and back in the middle of listening, it goes on, and counts again', async (t) => {
  await say(note('g'), 'Bring pods');
  let tries = 0;
  voice.hear = () => (tries++, never());
  await opens(t);
  await soon(1, () => tries);
  putAway();
  page.visibilityState = 'visible';
  page.dispatchEvent(new Event('visibilitychange'));
  await opens(t);
  await passes(t, 5000);
  assert.equal(tries, 1);
  await passes(t, 5000);
  await soon(2, () => tries);
});

const failed = async () => ({ text: '', failed: true });
for (const [what, listening] of [['closes Dodgy', never], ['fails', () => Promise.reject(new Error('unreadable'))], ['fails, and says so with no words', failed]] as const)
  test(`listening that ${what} every time ends after three starts, and the note says so`, async (t) => {
    let tries = 0;
    voice.hear = () => (tries++, listening());
    await saveNote(note('g', 'Bring pods.'));
    await say(note('g', 'Bring pods.'), 'and paint');
    // Each start leaves more time to use Dodgy first.
    for (const [i, later] of [0, 10000, 60000].entries()) {
      await opens(t);
      if (later) await passes(t, later - 1);
      assert.equal(tries, later ? i : 1);
      await passes(t, 1);
      await soon(i + 1, () => tries);
    }
    assert.deepEqual([await general(), await left()], [['Bring pods.'], 1]);
    for (let i = 0; i < 2; i++) {
      await opens(t);
      await soon(0, left);
      assert.deepEqual([tries, await general()], [3, ['Bring pods. (Couldn’t write down what was said.)']]);
    }
    assert.equal(localStorage.length, 0);
  });

test('with no room to count a try, it’s still written down', async (t) => {
  await say(note('g'), 'Bring pods');
  settingsLimit.chars = 0;
  await opens(t);
  settingsLimit.chars = Infinity;
  await soon(0, left);
  assert.deepEqual(await general(), ['Bring pods']);
});

test('waiting for an open note box doesn’t count', async (t) => {
  await say(note('g'), 'Bring pods');
  for (let i = 0; i < 4; i++) {
    openNote();
    await opens(t);
    await passes(t, 1000);
    assert.deepEqual([await general(), await left()], [[], 1]);
  }
  closeNote();
  await opens(t);
  await soon(['Bring pods'], general);
  await soon(0, left);
  putAway();
  assert.equal(localStorage.length, 0);
});

test('words that come once their box is closed go in the note as it is by then', async (t) => {
  // The note was opened again meanwhile, and more was typed.
  await saveNote(note('g', 'Bring pods'));
  const { add } = await say(note('g', 'Bring pods'), 'and paint');
  openNote();
  const added = add('and paint', { note: note('g', 'Bring pods') });
  await saveNote(note('g', 'Bring ten pods'));
  closeNote();
  await passes(t, 500);
  await added;
  assert.deepEqual([await general(), await left()], [['Bring ten pods and paint'], 0]);
  // This one had no words yet, so only its box knew that its place changed.
  const other = await say(note('d'), 'Goes wide', { layout: 'f' });
  await other.add('Goes wide', { note: note('d'), place: { team: 'heat', player: 'smith' } });
  assert.deepEqual([await smiths(), await left()], [['Goes wide'], 0]);
});

test('what’s typed just before the box closes stays, also when saving takes a moment', async (t) => {
  await saveNote(note('g', 'Bring pods'));
  const { add } = await say(note('g', 'Bring pods'), 'and paint');
  openNote();
  const added = add('and paint', { note: note('g', 'Bring pods') });
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (value, key) {
    const until = performance.now() + 100;
    const busy = () => performance.now() < until && (this.get('busy').onsuccess = busy);
    busy();
    return put.call(this, value, key);
  };
  for (const typed of ['Bring', 'Bring ten', 'Bring ten pods']) void saveNote(note('g', typed));
  closeNote();
  await passes(t, 500);
  await added;
  IDBObjectStore.prototype.put = put;
  assert.deepEqual(await general(), ['Bring ten pods and paint']);
});

test('two recordings for one note that go in at the same moment both do', async (t) => {
  await saveNote(note('g', 'Bring pods'));
  const last = { note: note('g', 'Bring pods') };
  openNote();
  const added = [];
  for (const said of ['and paint', 'and tape']) {
    added.push((await say(last.note, said)).add(said, last));
    await passes(t, 2);
  }
  closeNote();
  await passes(t, 500);
  await Promise.all(added);
  assert.deepEqual([await general(), await left()], [['Bring pods and paint and tape'], 0]);
});

for (const first of [true, false])
  test(`with no room${first ? '' : ' any more'}, words that come once their box is closed wait with their note`, async (t) => {
    await saveNote(note('g', 'Bring pods'));
    if (first) fullAfter(0);
    const { add } = await say(note('g', 'Bring pods'), 'and paint');
    fullAfter(0);
    await add('and paint', { note: note('g', 'Bring pods') });
    // The note isn't in yet, so a recording that is stays.
    assert.deepEqual([await general(), await left()], [['Bring pods and paint'], first ? 0 : 1]);
    roomAgain();
    await passes(t, 5000);
    for (let i = 0; i < 2; i++) {
      await opens(t);
      await soon(0, left);
      assert.deepEqual(await general(), ['Bring pods and paint']);
    }
  });

test('with no room, a recording with no words in it isn’t waited for', async (t) => {
  fullAfter(0);
  const { written } = await say(note('g'), '');
  assert.equal(isUnsaved(), true);
  await written();
  assert.equal(isUnsaved(), false);
  roomAgain();
  await passes(t, 5000);
  assert.equal(await left(), 0);
});

// It opens with the older words, and saves those, or with the new ones.
for (const [has, typed] of [['older', 'Bring ten pods'], ['new', 'Bring pods and paint, and tape']])
  test(`a note box opened with the ${has} words just as they go in doesn’t lose them`, async (t) => {
    await saveNote(note('g', 'Bring pods'));
    await say(note('g', 'Bring pods'), 'and paint');
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === 'notes:general') openNote();
      return put.call(this, value, key);
    };
    await opens(t);
    IDBObjectStore.prototype.put = put;
    await soon(['Bring pods and paint'], general);
    await saveNote(note('g', typed));
    closeNote();
    await passes(t, 500);
    await soon(0, left);
    assert.deepEqual(await general(), [has === 'new' ? typed : typed + ' and paint']);
  });

test('a draft with no words yet doesn’t take them out again at the next start, and doesn’t stay', async (t) => {
  // A player was picked, and nothing was typed.
  const last = { note: note('d'), place: { team: 'heat', player: 'smith' } };
  for (const closed of [true, false])
    for (const later of [0, 1000]) {
      await saveNote(last.note, last.place);
      keepDraft(last.note, last.place);
      const { add } = await say(last.note, 'Goes wide', last.place);
      if (closed) await opens(t);
      else await add('Goes wide', last);
      await soon(0, left);
      if (later) {
        await passes(t, later);
        assert.equal(localStorage.length, 0);
      }
      await opens(t);
      assert.deepEqual(await smiths(), ['Goes wide']);
    }
});

test('an open note box doesn’t save over the words: they go in once it’s closed', async (t) => {
  await saveNote(note('g', 'Bring pods'));
  await say(note('g', 'Bring pods'), 'and paint');
  openNote();
  await opens(t);
  await passes(t, 5000);
  await saveNote(note('g', 'Bring ten pods'));
  assert.deepEqual(await general(), ['Bring ten pods']);
  closeNote();
  await passes(t, 500);
  await soon(['Bring ten pods and paint'], general);
});
