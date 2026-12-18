import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bunkerBox } from './bunkerBox.ts';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types.ts';

test('Home field picture: the bunkers plus 4 ft, so the empty edges are cropped', () => {
  assert.deepEqual(bunkerBox([[20, 10, 30, 10, 30, 20], [130, 100, 131, 101]]), [16, 6, 119, 99]);
});

test('Home field picture: no bunkers shows the whole field', () => {
  assert.deepEqual(bunkerBox([]), [0, 0, FIELD_LENGTH, FIELD_WIDTH]);
});
