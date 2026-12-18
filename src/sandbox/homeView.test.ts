import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME_VIEW } from './homeView.ts';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types.ts';

test('Home field picture: the whole field and its boundary line always show', () => {
  const [x, y, w, h] = HOME_VIEW;
  assert.ok(x < 0 && y < 0, 'starts outside the field');
  assert.ok(x + w > FIELD_LENGTH && y + h > FIELD_WIDTH, 'ends outside the field');
});
