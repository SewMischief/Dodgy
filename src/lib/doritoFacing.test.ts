import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doritoRot } from './doritoFacing.ts';

test('a new Dorito points at the 50 from either half (it pointed away on the far half before)', () => {
  assert.equal(doritoRot(30), 0);
  assert.equal(doritoRot(120), 180);
});
