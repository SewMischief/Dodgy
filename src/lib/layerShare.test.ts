import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Mark } from './types.ts';

const { authorsOf, byShown, creditMarks, mergedText, mergeMarks } = await import('./layerShare.ts');

const lane = (id: string, by?: string): Mark => ({ id, layer: 'lane', points: [0, 0, 10, 10], ...(by ? { by } : {}) });

test('lines I drew get my name; lines from others keep theirs', () => {
  const out = creditMarks([lane('a'), lane('b', 'Coach')], ' Goldy ');
  assert.deepEqual(out.map((m) => m.by), ['Goldy', 'Coach']);
  assert.equal(creditMarks([lane('a')], '  ')[0].by, undefined);
});

test('adding received layers keeps mine and adds only new lines', () => {
  const mine = [lane('a', 'Goldy')];
  const { marks, added } = mergeMarks(mine, [{ ...lane('a', 'Coach'), points: [1, 1, 2, 2] }, lane('b', 'Coach')], 'Goldy');
  assert.equal(added, 1);
  assert.deepEqual(marks.map((m) => [m.id, m.by]), [['a', 'Goldy'], ['b', 'Coach']]);
});

test("people on a field, and hiding one person's lines", () => {
  const marks = [lane('a', 'Coach'), lane('b'), lane('c', 'Sam'), lane('d', 'Coach')];
  assert.deepEqual(authorsOf(marks), ['Coach', 'Sam']);
  assert.deepEqual(marks.filter((m) => byShown(m, ['Coach'])).map((m) => m.id), ['b', 'c']);
});

test('a changed line sent again takes the old copy’s place, and a line you drew stays (AC’s T8, Dec 29)', () => {
  const moved = (id: string, by?: string) => ({ ...lane(id, by), points: [1, 1, 2, 2] });
  const mine = [{ ...lane('a', 'Coach'), locked: true }, lane('b'), lane('c', 'Sam')];
  const got = mergeMarks(mine, [moved('a', 'Coach'), moved('b', 'Goldy'), lane('c', 'Sam')], 'Goldy');
  assert.deepEqual([got.added, got.changed, got.kept], [0, 1, 1]);
  assert.deepEqual(got.marks, [{ ...moved('a', 'Coach'), locked: true }, lane('b'), lane('c', 'Sam')]);
  assert.equal(mergedText(0, 1, 1), 'Updated 1 line. Your own version of 1 line stays');
  assert.equal(mergedText(2, 1, 0), 'Added 2 lines, updated 1 line');
  assert.equal(mergedText(0, 0, 0), 'You already have those lines');
});
