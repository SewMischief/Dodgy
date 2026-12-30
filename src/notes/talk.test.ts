// What's said in a quick note is on the device before Dodgy says it's writing it down, so closing Dodgy then loses nothing.
import { beforeEach, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { voice } from '../../scripts/test-device.mjs';
import type { Layout, LayoutNote } from '../lib/types';

globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible' }) as unknown as Document;
globalThis.window = globalThis as unknown as Window & typeof globalThis;
const { clear, keys } = await import('idb-keyval');
const { keepDraft, loadGeneral, saveDraft, saveNote } = await import('./save.ts');
const { keepTalk } = await import('./talk.ts');
const { closeNote, openNote } = await import('./box.ts');
const { loadLayout, saveLayout } = await import('../lib/store.ts');
const { loadTeamFile } = await import('../track/teams.ts');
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

beforeEach(async (t) => {
  (t as TestContext).mock.timers.enable({ apis: ['setTimeout'] });
  await clear();
  localStorage.clear();
  Object.assign(voice, { here: true, hear: hears });
});

const passes = async (t: TestContext, ms: number) => {
  t.mock.timers.tick(ms);
  for (const end = performance.now() + 25; performance.now() < end; ) await new Promise(setImmediate);
};
const opens = (t: TestContext) => {
  saveDraft();
  return passes(t, 1500);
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

test('a recording whose words are in already adds nothing', async (t) => {
  await saveNote(note('g', 'Bring pods and paint'));
  await say(note('g'), 'Bring pods');
  await opens(t);
  await soon(0, left);
  assert.deepEqual(await general(), ['Bring pods and paint']);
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
  const written = await say(note('g'), 'Bring pots');
  openNote();
  await opens(t);
  await saveNote(note('g', 'Bring pods'));
  await written();
  closeNote();
  await passes(t, 500);
  assert.deepEqual([await general(), await left()], [['Bring pods'], 0]);
});

test('once its words are in, or there were none, a recording is gone', async (t) => {
  const written = await say(note('g'), 'Bring pods');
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

for (const [what, never] of [['closes Dodgy', () => new Promise<never>(() => {})], ['fails', () => Promise.reject(new Error('unreadable'))]] as const)
  test(`listening that ${what} every time ends after three starts, and the note says so`, async (t) => {
    let tries = 0;
    voice.hear = () => (tries++, never());
    await saveNote(note('g', 'Bring pods.'));
    await say(note('g', 'Bring pods.'), 'and paint');
    for (let i = 1; i <= 3; i++) {
      await opens(t);
      await soon(i, () => tries);
    }
    assert.deepEqual([await general(), await left()], [['Bring pods.'], 1]);
    for (let i = 0; i < 2; i++) {
      await opens(t);
      await soon(0, left);
      assert.deepEqual([tries, await general()], [3, ['Bring pods. (Couldn’t write down what was said.)']]);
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
