import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bunkerBox } from './bunkerBox.ts';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types.ts';

test('Home field picture: the whole length (start bunkers show), sidelines cropped to the bunkers plus 4 ft', () => {
  assert.deepEqual(bunkerBox([[20, 10, 30, 10, 30, 20], [130, 100, 131, 101]]), [0, 6, FIELD_LENGTH, 99]);
});

test('Home field picture: never past the field', () => {
  assert.deepEqual(bunkerBox([[2, 1, 148, 119]]), [0, 0, FIELD_LENGTH, FIELD_WIDTH]);
});

test('Home field picture: no bunkers shows the whole field', () => {
  assert.deepEqual(bunkerBox([]), [0, 0, FIELD_LENGTH, FIELD_WIDTH]);
});
