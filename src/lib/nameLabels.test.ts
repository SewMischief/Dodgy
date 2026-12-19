import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanNameAt, labelParts, labelText, nameFor, nextSide, nudge, sideFacing } from './nameLabels.ts';

test('uses each end its own name, and one name for both when only one is set', () => {
  assert.equal(nameFor({ name: 'Viper', name2: 'Dallas' }, 1), 'Viper');
  assert.equal(nameFor({ name: 'Viper', name2: 'Dallas' }, 2), 'Dallas');
  assert.equal(nameFor({ name: 'Home' }, 2), 'Home');
  assert.equal(nameFor({ name2: 'God' }, 1), 'God');
  assert.equal(nameFor({}, 1), '');
});
test('shows both names on two lines only when they differ', () => {
  assert.equal(labelText({ name: 'Viper', name2: 'Dallas' }, 'all'), 'Viper\nDallas');
  assert.equal(labelText({ name: 'Viper', name2: 'Dallas' }, undefined), 'Viper\nDallas');
  assert.equal(labelText({ name: 'Home' }, 'all'), 'Home');
  assert.equal(labelText({ name: 'Viper', name2: 'Dallas' }, 2), 'Dallas');
});
test('turns in 15 degree steps, nudges a foot, and forgets a label put back', () => {
  assert.deepEqual(nudge(undefined, 0, 0, 1), { dx: 0, dy: 0, rot: 15 });
  assert.deepEqual(nudge(undefined, 0, 0, -1), { dx: 0, dy: 0, rot: 345 });
  assert.equal(nudge({ dx: 0, dy: 0, rot: 345 }, 0, 0, 1), undefined);
  assert.deepEqual(nudge(undefined, 1, -1, 0), { dx: 1, dy: -1, rot: 0 });
  assert.deepEqual(nudge({ dx: 12, dy: 0, rot: 0 }, 1, 0, 0), { dx: 12, dy: 0, rot: 0 });
});
test('cycles All, Side 1, Side 2 and knows which end a face looks at', () => {
  assert.equal(nextSide(undefined), 1);
  assert.equal(nextSide(1), 2);
  assert.equal(nextSide(2), 'all');
  assert.equal(sideFacing(-1), 1);
  assert.equal(sideFacing(1), 2);
});

test('a shared file keeps a sane label nudge and turn, and drops a bad one', () => {
  assert.deepEqual(cleanNameAt({ dx: 2, dy: -1, rot: 405 }), { dx: 2, dy: -1, rot: 45 });
  assert.equal(cleanNameAt({ dx: 999, dy: 0, rot: 0 }), undefined);
  assert.equal(cleanNameAt({ dx: '1', dy: 0, rot: 0 }), undefined);
  assert.equal(cleanNameAt(null), undefined);
});

test('Flip turns each end\'s name to read upright from its own end', () => {
  assert.deepEqual(labelParts({ name: 'Viper', name2: 'Dallas' }, 'all', false), [{ text: 'Viper\nDallas', rot: 0, dx: 0 }]);
  assert.deepEqual(labelParts({ name: 'Viper', name2: 'Dallas' }, 'all', true), [
    { text: 'Viper', rot: 90, dx: -1.6 },
    { text: 'Dallas', rot: -90, dx: 1.6 },
  ]);
  assert.deepEqual(labelParts({ name: 'Home' }, 2, true), [{ text: 'Home', rot: -90, dx: 0 }]);
  assert.deepEqual(labelParts({}, 'all', true), []);
});
