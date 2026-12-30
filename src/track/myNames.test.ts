import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { nameMine, tagsOf } = await import('./myNames.ts');

const b = (id: string, x: number, more = {}) => ({ id, typeId: 'can', x, y: 10, rot: 0, orientation: 'upright' as const, ...more });

test('a scout’s own name goes on both ends, and an empty one takes it off', () => {
  const m = nameMine({}, { id: 'a', twinId: 'b' }, 'Fridge');
  assert.deepEqual(m, { a: 'Fridge', b: 'Fridge' });
  assert.deepEqual(nameMine(m, { id: 'b', twinId: 'a' }, ' '), {});
});

test('tags show our code from its own end, with the scout’s name beside it, and leave the layout alone', () => {
  const layout = { bunkers: [b('a', 10, { name: 'Viper', name2: 'Cobra' }), b('b', 140, { name: 'Viper', name2: 'Cobra' }), b('c', 40), b('d', 50)], zones: [] } as never;
  const before = JSON.stringify(layout);
  assert.deepEqual(tagsOf(layout, { a: 'Fridge', c: 'Tank' }).map((t) => [t.id, t.ours, t.mine]), [['a', 'Viper', 'Fridge'], ['b', 'Cobra', ''], ['c', '', 'Tank']]);
  assert.equal(JSON.stringify(layout), before);
});
