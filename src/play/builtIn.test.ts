import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import { firstBunkers, NXL_2026_LAYOUTS } from '../lib/nxlLayouts.ts';
import { trueBunkers } from '../lib/trueLayouts.ts';
import { exampleLayouts } from '../field/examples.ts';

const { builtIn, playFields } = await import('./builtIn.ts');

test('Play’s Switch layout lists each built-in layout once, under the name its saved plays use', () => {
  const list = builtIn();
  assert.deepEqual(list.map((f) => f.name), ['World Cup 2026', 'Lonestar 2026', 'European Championships 2026', 'Midwest 2026', 'Mid-Atlantic 2026', 'Tampa Bay 2026', 'Hormesis 1v1 2023', 'World Cup 2021']);
  assert.equal(new Set(list.map((f) => f.id)).size, list.length);
});

test('and each is the true layout, not the traced one', () => {
  for (const n of NXL_2026_LAYOUTS) {
    const f = builtIn().find((x) => x.name === n.name.replace(' Open', ''))!;
    const at = (b: { typeId: string; x: number; y: number; rot: number }) => [b.typeId, b.x, b.y, b.rot];
    assert.deepEqual(f.bunkers.map(at), trueBunkers(n.id, firstBunkers(n)).map(at), n.name);
  }
});

test('Field Day’s own copies aren’t listed a second time, until one is changed', () => {
  const mine = exampleLayouts().map(({ id, name, bunkers, startBoxes }) => ({ id, name, bunkers, startBoxes }));
  const names = (l: typeof mine) => playFields(l).map((f) => f.name);
  const all = ['World Cup 2026', 'Lonestar Open 2026', 'European Championships 2026', 'Midwest Open 2026', 'Mid-Atlantic Open 2026', 'Tampa Bay 2026', 'Hormesis 1v1 2023', 'World Cup 2026', 'World Cup 2021'];
  assert.deepEqual(names(mine), all);
  const ids = playFields(mine).map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(builtIn().every((b) => ids.includes(b.id)), 'plays and times saved on any of them still find it');
  const edited = mine.map((f) => (f.name.startsWith('Midwest') ? { ...f, bunkers: f.bunkers.slice(1) } : f));
  assert.deepEqual(names(edited), [...all.slice(0, 8), 'Midwest 2026', 'World Cup 2021']);
  assert.ok(playFields(edited).some((f) => f.id === 'example-nxl-2026-midwest'));
});

test('Dodgy’s own fields are left as they are', () => {
  const mine = [{ id: 'nxl-2026-lonestar', name: 'Lonestar Open 2026', bunkers: exampleLayouts()[1].bunkers }];
  assert.deepEqual(playFields(mine), [...mine, ...builtIn()]);
});
