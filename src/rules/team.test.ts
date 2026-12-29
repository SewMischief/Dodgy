import '../../scripts/test-device.mjs';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { clear, set } from 'idb-keyval';
import { teamBooks } from '../../scripts/e2e/teamBooks.mjs';
import type { OwnBook } from './own.ts';
import type { Rulebook } from './types.ts';

const { addOwn, loadOwn, loadText, removeOwn } = await import('./own.ts');
const { canShare, checkTeam, removeForTeam, share } = await import('./team.ts');
const { cleanBook } = await import('./parse.ts');

const coach = { id: 'c', name: 'Coach', level: 'game' };
const player = { id: 'p', name: 'Player', level: 'send' };
const rules = (id: string): Rulebook => ({ id, title: 'x.pdf', subtitle: '', year: '', page: '', pdf: '', extracted: 'Dec 28, 2026', chapters: [{ num: '1', title: 'One', page: 1, sections: [{ num: '1.0', title: 'One', page: 1, rules: [{ num: '1.1', page: 1, blocks: [{ depth: 0, text: 'Stop.' }] }] }] }] });
const own = (id: string): OwnBook => ({ id, name: 'League', added: 1, has: '1 chapter, 1 rule' });

let team = teamBooks();
let who: object | null = coach;
let signal = true;
let asked = 0;
globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
  asked++;
  if (!signal) throw new TypeError('Load failed');
  const a = team.answer(who, init.method ?? 'GET', String(url), init.body as string);
  return new Response(JSON.stringify(a.body), { status: a.status });
}) as typeof fetch;

/** Another device, signed in as someone. */
async function device(as: object | null) {
  await clear();
  localStorage.clear();
  localStorage.setItem('team-plans', '1');
  who = as;
}
beforeEach(async () => {
  team = teamBooks();
  signal = true;
  await device(coach);
});

test('a sent rulebook reaches a teammate, who can read it but not remove it', async () => {
  await checkTeam();
  assert.equal(canShare(), true);
  await addOwn(own('a'), rules('a'));
  assert.equal(await share(own('a')), undefined);
  assert.deepEqual((await loadOwn())[0].team, { by: 'Coach', mine: true });

  await device(player);
  assert.equal(await checkTeam(), true);
  assert.equal(canShare(), false);
  const [b] = await loadOwn();
  assert.deepEqual([b.name, b.team], ['League', { by: 'Coach', mine: false }]);
  assert.deepEqual(await loadText('a'), rules('a'));
  assert.equal(await checkTeam(), false, 'nothing new the second time');
  assert.match((await removeForTeam('a'))!, /Only whoever added it/);
});

test('removed for the team, it goes, but not from who sent it or who wrote on it', async () => {
  await addOwn(own('a'), rules('a'));
  await share(own('a'));
  assert.equal(await removeForTeam('a'), undefined);
  assert.deepEqual((await loadOwn()).map((b) => [b.id, b.team, b.removed]), [['a', undefined, true]]);
  assert.match((await share(own('a')))!, /Add the PDF again/, 'its id can’t be used again');

  for (const wrote of [false, true]) {
    await device(coach);
    const id = 'b' + wrote;
    await addOwn(own(id), rules(id));
    await share(own(id));
    await device(player);
    await checkTeam();
    if (wrote) await set('rules:marks', { [id + ':1.1']: { note: 'Mine', at: 1 } });
    team.answer(coach, 'DELETE', `https://x/api/rulebooks/${id}`);
    await checkTeam();
    assert.deepEqual((await loadOwn()).map((b) => b.removed), wrote ? [true] : []);
  }
});

test('no signal, signed out, or never signed in: nothing here is lost or asked for', async () => {
  await addOwn(own('a'), rules('a'));
  signal = false;
  assert.match((await share(own('a')))!, /Try again with signal/);
  assert.equal((await loadOwn())[0].team, undefined);
  signal = true;
  await share(own('a'));
  signal = false;
  assert.equal(await checkTeam(), false);
  signal = true;
  who = null;
  assert.equal(await checkTeam(), false);
  assert.equal(canShare(), false);
  assert.equal((await loadOwn()).length, 1);
  localStorage.clear();
  asked = 0;
  await checkTeam();
  assert.equal(asked, 0);
  await removeOwn('a');
});

test('a book from the team is checked: its own id, no links, and nothing odd in it', () => {
  const bad = { ...rules('evil'), page: 'javascript:alert(1)', pdf: 'https://elsewhere.example', chapters: [...rules('x').chapters, { ...rules('x').chapters[0], sections: [{ rules: [null, { num: '1.1', blocks: [{ text: 7 }, { depth: 99, text: '<b>hi</b>' }] }] }] }] };
  const b = cleanBook(bad, 'a')!;
  assert.deepEqual([b.id, b.page, b.pdf], ['a', '', '']);
  const nums = b.chapters.map((c) => c.num);
  assert.equal(new Set(nums).size, 2);
  assert.deepEqual(b.chapters[1].sections[0].rules, [{ num: '1.1 (2)', page: 1, blocks: [{ depth: 3, text: '<b>hi</b>' }] }]);
  for (const x of [null, [], 'x', {}, { chapters: 'x' }, { chapters: [{ sections: [{}] }] }]) assert.equal(cleanBook(x, 'a'), null);
});
