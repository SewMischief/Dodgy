import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Layout } from '../lib/types';
import type { Breakout } from '../track/types';

const { clear } = await import('idb-keyval');
const { listLayouts, loadLayout, saveLayout } = await import('../lib/store.ts');
const { layoutFile } = await import('../lib/share.ts');
const { openFiles } = await import('./open.ts');
const { loadBreakouts } = await import('../track/store.ts');
const { exampleLayouts } = await import('../field/examples.ts');

beforeEach(() => clear());

const lane = (id: string, y = 60) => ({ id, layer: 'lane' as const, points: [6, y, 105, 20] });
const zone = { id: 'z1', name: 'Danger', points: [60, 40, 90, 40, 90, 60], color: '#ff0000' };
/** World Cup 2026 with nothing drawn on it: every Field Day has one. */
const worldCup = (): Layout => exampleLayouts()[0];
const blank = (name: string, more: Partial<Layout> = {}): Layout => ({ id: name, name, createdAt: 1, updatedAt: 1, bunkers: [], zones: [], ...more });
const opened = async (l: Layout) => (await loadLayout((await openFiles([layoutFile(l)])).id!))!;
const names = async () => (await listLayouts()).map((l) => l.name).sort();

// Field Day check (Dec 29): the friend's lines were dropped with no message, because only the bunkers were compared.
test('a friend’s plan on a layout you have opens with everything on it, and yours stays as it was', async () => {
  await saveLayout(worldCup());
  const theirs = { ...worldCup(), marks: [lane('a'), lane('b', 70)], zones: [zone] };
  theirs.bunkers[0].name = 'Home';
  const l = await opened(theirs);
  assert.equal(l.marks?.length, 2);
  assert.equal(l.zones.length, 1);
  assert.equal(l.bunkers[0].name, 'Home');
  assert.equal((await loadLayout(worldCup().id))!.marks, undefined);
  assert.deepEqual(await names(), ['World Cup 2026', 'World Cup 2026 (2)']);
});

test('opening the same file again opens the copy that’s here, with what you drew on it since', async () => {
  await saveLayout(worldCup());
  const theirs = { ...worldCup(), marks: [lane('a')] };
  const first = await opened(theirs);
  await saveLayout({ ...first, marks: [...first.marks!, lane('mine', 90)] });
  const again = await opened(theirs);
  assert.equal(again.id, first.id);
  assert.equal(again.marks?.length, 2);
  assert.equal((await names()).length, 2);
});

test('a layout with nothing new in it is not copied', async () => {
  await saveLayout({ ...worldCup(), marks: [lane('mine')] });
  assert.equal((await opened(worldCup())).id, worldCup().id);
  assert.equal((await names()).length, 1);
});

test('your own saved file brings back what you deleted since', async () => {
  await saveLayout(worldCup());
  const l = await opened({ ...worldCup(), marks: [lane('a'), lane('b', 70), lane('c', 80)] });
  assert.equal(l.marks?.length, 3);
});

test('an updated plan opens as sent when only a line moved, a name changed, or a bunker lies down', async () => {
  const mine = { ...worldCup(), marks: [lane('a')] };
  await saveLayout(mine);
  assert.deepEqual((await opened({ ...mine, marks: [lane('a', 90)] })).marks![0].points, [6, 90, 105, 20]);
  const renamed = structuredClone(mine);
  renamed.bunkers[3].name2 = 'Corner';
  assert.equal((await opened(renamed)).bunkers[3].name2, 'Corner');
  const turned = structuredClone(mine);
  const i = turned.bunkers.findIndex((b) => b.typeId === 'giantwedge');
  turned.bunkers[i].orientation = turned.bunkers[i].orientation === 'lying' ? 'upright' : 'lying';
  assert.equal((await opened(turned)).bunkers[i].orientation, turned.bunkers[i].orientation);
});

test('the breakouts in a file come with it, on a new field or one that’s already here, and only once', async () => {
  const run = (id: string, x = 40): Breakout => ({ id, layoutId: 'theirs', name: id, slots: [{ label: 'Snake', steps: [{ beat: 1, x, y: 100 }] }], updatedAt: 1 });
  const theirs = { ...worldCup(), marks: [lane('a')] };
  const open = async (...b: Breakout[]) => (await openFiles([layoutFile(theirs, b)])).id!;
  const here = async (id: string) => (await loadBreakouts(id)).map((b) => b.name);
  await saveLayout(worldCup());
  const id = await open(run('Fast snake'));
  assert.notEqual(id, worldCup().id);
  assert.deepEqual(await here(id), ['Fast snake']);
  assert.equal(await open(run('Fast snake'), run('Slow snake', 60)), id);
  assert.deepEqual(await here(id), ['Fast snake', 'Slow snake']);
  assert.deepEqual(await here(worldCup().id), [], 'yours stays as it was');
});

test('fields with no bunkers are told apart', async () => {
  await saveLayout(blank('My empty field'));
  const l = await opened(blank('Lanes', { marks: [lane('a')] }));
  assert.equal(l.name, 'Lanes');
  assert.equal(l.marks?.length, 1);
  assert.equal((await opened(blank('Practice'))).name, 'Practice');
  assert.equal((await opened(blank('Lanes', { marks: [lane('a')] }))).id, l.id);
});

test('a file from a newer version says so, and any other bad file gets a plain message', async () => {
  const file = (text: string) => new File([text], 'x.dodgy.json', { type: 'application/json' });
  const said = async (text: string) => (await openFiles([file(text)])).error!;
  assert.match(await said(JSON.stringify({ made: { app: '2030.01.01.0000', data: 99 }, bunkers: [] })), /newer version/);
  for (const bad of ['hello', '{}', '']) assert.equal(await said(bad), 'That doesn’t look like a layout.');
});
