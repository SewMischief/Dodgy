import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorsOf, byShown, creditMarks, mergeMarks } from './layerShare.ts';
import type { Mark } from './types.ts';

const lane = (id: string, by?: string): Mark => ({ id, layer: 'lane', points: [0, 0, 10, 10], ...(by ? { by } : {}) });

test('lines I drew get my name; lines from others keep theirs', () => {
  const out = creditMarks([lane('a'), lane('b', 'Coach')], ' Goldy ');
  assert.deepEqual(out.map((m) => m.by), ['Goldy', 'Coach']);
  assert.equal(creditMarks([lane('a')], '  ')[0].by, undefined);
});

test('adding received layers keeps mine and adds only new lines', () => {
  const mine = [lane('a', 'Goldy')];
  const { marks, added } = mergeMarks(mine, [{ ...lane('a', 'Coach'), points: [1, 1, 2, 2] }, lane('b', 'Coach')]);
  assert.equal(added, 1);
  assert.deepEqual(marks.map((m) => [m.id, m.by]), [['a', 'Goldy'], ['b', 'Coach']]);
});

test("people on a field, and hiding one person's lines", () => {
  const marks = [lane('a', 'Coach'), lane('b'), lane('c', 'Sam'), lane('d', 'Coach')];
  assert.deepEqual(authorsOf(marks), ['Coach', 'Sam']);
  assert.deepEqual(marks.filter((m) => byShown(m, ['Coach'])).map((m) => m.id), ['b', 'c']);
});
