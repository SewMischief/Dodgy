import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CENTER_WEDGE, layCenterWedge } from './wc26Wedge.ts';
import { mirrorHalf } from '../lib/mirror.ts';
import type { PlacedBunker } from '../lib/types.ts';

const OLD = mirrorHalf([['giantwedge', 59.5, 75.5, 0, 'upright', 'Center wedge'], ['wedge', 55, 92, 0, 'lying']], 'wc26b');
const pose = (bs: PlacedBunker[]) => bs.filter((b) => b.typeId === 'giantwedge').map((b) => [b.x, b.rot, b.orientation]);

test('the World Cup 2026 Center wedge starts lying down, long side across the field, on both halves', () => {
  const now = mirrorHalf([['giantwedge', CENTER_WEDGE.x, CENTER_WEDGE.y, CENTER_WEDGE.rot, CENTER_WEDGE.orientation]], 'x');
  assert.deepEqual(pose(now), [[59.5, 90, 'lying'], [90.5, 90, 'lying']]);
  // A fresh copy is already right, so the launch step leaves it be.
  assert.equal(layCenterWedge(now), now);
});

test('a copy still standing the old way is laid down, twin and all; other bunkers are untouched', () => {
  const out = layCenterWedge(OLD);
  assert.deepEqual(pose(out), [[59.5, 90, 'lying'], [90.5, 90, 'lying']]);
  assert.equal(out[0].name, 'Center wedge');
  assert.deepEqual(out.filter((b) => b.typeId === 'wedge'), OLD.filter((b) => b.typeId === 'wedge'));
});

test('a Center wedge someone turned, laid down, moved, or set is left as they left it', () => {
  const edits: Array<Partial<PlacedBunker>> = [{ rot: 30 }, { orientation: 'lying' }, { x: 61 }, { set: true }];
  for (const e of edits) {
    const mine = OLD.map((b, i) => (i === 0 ? { ...b, ...e } : b));
    assert.deepEqual(layCenterWedge(mine)[0], mine[0]);
  }
});
