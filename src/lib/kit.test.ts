import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inPicker } from './kit.ts';

test('the Build picker leaves out the tall cake (not in the 2027 kit) and the start boxes', () => {
  assert.equal(inPicker({ id: 'tallcake' }), false);
  assert.equal(inPicker({ id: 'startbase' }), false);
  assert.equal(inPicker({ id: 'cake' }), true);
  assert.equal(inPicker({ id: 'dorito' }), true);
});
