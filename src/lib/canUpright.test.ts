// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixPose } from './poses.ts';

test('the can only stands upright (Goldy, Dec 20: it never lies down)', () => {
  const lib = readFileSync(new URL('./library.ts', import.meta.url), 'utf8');
  const row = lib.split('\n').find((l) => l.includes("{ id: 'can',"))!;
  assert.match(row, /orientations: \['upright'\]/);
});

test('a can saved lying down opens standing up', () => {
  const b = { id: 'a', typeId: 'can', x: 10, y: 20, rot: 0, orientation: 'lying' as const };
  assert.equal(fixPose(b, ['upright']).orientation, 'upright');
});

test('a pose the bunker can take, or an unknown bunker, is kept as is', () => {
  const b = { orientation: 'lying' as const };
  assert.equal(fixPose(b, ['lying', 'upright']), b);
  assert.equal(fixPose(b, undefined), b);
});
