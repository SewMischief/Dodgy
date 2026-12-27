import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanParts, PARTS, partsIn, partsText, without, type Content } from './parts.ts';

const plan = (tag: string): Content => ({
  bunkers: [
    { id: tag, typeId: 'can', x: 5, y: 60, rot: 0, orientation: 'upright', name: tag + ' home', nameAt: { x: 1, y: 1, rot: 0 } },
    { id: tag + '2', typeId: 'can', x: 9, y: 9, rot: 0, orientation: 'upright' },
  ] as Content['bunkers'],
  zones: [{ id: tag, name: tag, points: [0, 0, 1, 1, 2, 0], color: '#fff' }],
  marks: (['breakout', 'lane', 'bounce'] as const).map((layer) => ({ id: tag + layer, layer, points: [0, 0, 5, 5] })),
  notes: [{ id: tag, text: tag, at: 1, team: true }],
  breakouts: [{ id: tag, name: tag, slots: [] }],
});

test('leaving a part out takes all of it and nothing else', () => {
  assert.deepEqual(partsIn(plan('a')), { breakouts: 2, lanes: 1, bounces: 1, zones: 1, names: 1, notes: 1 });
  for (const p of PARTS) {
    const { [p]: _gone, ...rest } = partsIn(plan('a'));
    assert.deepEqual(partsIn(without(plan('a'), [p])), rest);
  }
  const bare = without(plan('a'), [...PARTS]);
  assert.deepEqual(bare.bunkers.map((b) => [b.x, b.y]), [[5, 60], [9, 9]]);
  assert.ok(!JSON.stringify(bare).includes('home'));
});

test('kept parts come whole from the other plan, bunker names by where they stand', () => {
  const c = without(plan('a'), ['names', 'lanes', 'breakouts'], plan('b'));
  assert.deepEqual(c.bunkers.map((b) => b.name), ['b home', undefined]);
  assert.deepEqual(c.marks.map((m) => m.id).sort(), ['abounce', 'bbreakout', 'blane']);
  assert.equal(c.breakouts[0].id, 'b');
  assert.equal(c.zones[0].id, 'a');
});

test('a list of parts reads well, and unknown ones are dropped', () => {
  assert.equal(partsText(['zones', 'notes']), 'zones and team notes');
  assert.equal(partsText(['lanes', 'zones', 'notes']), 'shooting lanes, zones, and team notes');
  assert.deepEqual(cleanParts(['notes', 'other', 5]), ['notes']);
  assert.deepEqual(cleanParts('notes'), []);
});
