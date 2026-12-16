import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slideHeading, slideKeys } from './info.ts';

test('the layout name is not repeated when it matches the event', () => {
  const h = slideHeading({ name: 'World Cup 2026', event: { name: 'World Cup 2026', place: 'Kissimmee, FL' } });
  assert.equal(h.title, 'World Cup 2026');
  assert.equal(h.sub, 'Kissimmee, FL');
});

test('a different layout name goes in the small line', () => {
  assert.equal(slideHeading({ name: 'Day 2 fix', event: { name: 'World Cup 2026' } }).sub, 'Day 2 fix');
  assert.deepEqual(slideHeading({ name: 'Practice field' }), { title: 'Practice field', sub: '' });
});

test('the key lists only layers that are showing and have something drawn', () => {
  const marks = [{ id: 'a', layer: 'lane' as const, points: [0, 0, 1, 1] }, { id: 'b', layer: 'breakout' as const, points: [0, 0, 1, 1] }];
  const keys = slideKeys({ marks }, (id) => id !== 'breakout');
  assert.deepEqual(keys.map((k) => k.label), ['Lanes']);
});
