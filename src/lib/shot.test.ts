import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markHeights } from './marks.ts';
import { gunFor, laneLook, lanePaint, shooterHeight } from './laneLook.ts';
import { DEFAULT_SETTINGS, type Mark } from './types.ts';

test('Shot card defaults keep lanes as they were: 6 ft shooter, gun at 4 ft, standard paint', () => {
  const s = { ...DEFAULT_SETTINGS };
  assert.equal(shooterHeight(s), 6);
  assert.equal(gunFor(6), 4);
  assert.equal(lanePaint(s), 2);
  const l = laneLook(s);
  assert.equal(l.gun, 4);
  assert.equal(l.paint, 2);
});

test('shooter height and paint flow into the lane look', () => {
  const l = laneLook({ ...DEFAULT_SETTINGS, shot: { height: 5.5, paint: 4 } });
  assert.equal(l.paint, 4);
  assert.ok(Math.abs(l.gun - 3.67) < 0.01, String(l.gun));
  assert.equal(shooterHeight({ ...DEFAULT_SETTINGS, personHeight: 5.75 }), 5.75, 'unset = the Profile player height');
});

test('a lane starts at the shooter gun even when its heights were saved, and keeps its own end height', () => {
  const m: Mark = { id: 'a', layer: 'lane', points: [0, 0, 100, 0], heights: [4, 2.5] };
  assert.deepEqual(markHeights(m, 3.5), [3.5, 2.5]);
  assert.deepEqual(markHeights({ id: 'b', layer: 'lane', points: [0, 0, 100, 0] }, 5), [5, 3]);
  assert.deepEqual(markHeights(m), [4, 2.5], 'default gun is 4 ft');
});
