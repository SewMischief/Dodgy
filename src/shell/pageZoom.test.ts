import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownsPinch } from './pageZoom.ts';

type N = { parentElement: N | null; ta: string };
const node = (ta: string, parentElement: N | null = null): N => ({ ta, parentElement });
const ta = (n: N) => n.ta;

test('a pinch on a field (touch-action none) stays in the app', () => {
  const page = node('auto');
  const field = node('none', page);
  const canvas = node('auto', field);
  assert.equal(ownsPinch(canvas, ta), true);
});

test('a pinch on a list or card zooms the page', () => {
  const page = node('auto');
  const card = node('manipulation', node('pan-y', page));
  assert.equal(ownsPinch(card, ta), false);
  assert.equal(ownsPinch(null, ta), false);
});
