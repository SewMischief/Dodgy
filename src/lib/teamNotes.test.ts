import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { post, sendAll, type TeamNote } from './teamNotes.ts';

const note = (text: string): TeamNote => ({ text, name: 'Sam', about: 'Home, Dodgy v1' });
const run = async (send: typeof post) => {
  const sent: string[] = [];
  await sendAll([['a', note('1')], ['b', note('2')], ['c', note('3')]], send, async (id) => void sent.push(id));
  return sent;
};

test('waiting notes leave this device only once they are sent', async () => {
  assert.deepEqual(await run(async () => true), ['a', 'b', 'c']);
  assert.deepEqual(await run(async (id) => id !== 'b'), ['a', 'c']);
  assert.deepEqual(await run(async (id) => { if (id === 'b') throw new TypeError('no signal'); return true; }), ['a']);
});

test('a note carries its words, sound, name, and page to the logistics app', async () => {
  let got: { url: string; form: FormData } | undefined;
  const ask = (async (url: string, init: RequestInit) => {
    got = { url, form: init.body as FormData };
    return new Response('{}');
  }) as unknown as typeof fetch;
  assert.equal(await post('id1', { ...note('Bigger dots'), sound: new Blob(['x'], { type: 'audio/mp4' }) }, ask), true);
  assert.equal(got!.url, 'https://logistics.sewmischief.com/api/notes');
  assert.deepEqual(['id', 'text', 'name', 'about'].map((k) => got!.form.get(k)), ['id1', 'Bigger dots', 'Sam', 'Home, Dodgy v1']);
  assert.equal((got!.form.get('sound') as File).type, 'audio/mp4');
});

// Field Day is public, so it has no way to email Goldy.
test('Suggest or report is in the Dodgy menu, above App settings, and not in Field Day', () => {
  const src = readFileSync(new URL('../components/DodgyMenu.tsx', import.meta.url), 'utf8');
  assert.match(src, /\{!SOLO && \([\s\S]{0,200}Suggest or report[\s\S]*<b>App settings<\/b>/);
});
