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
  const { marks, added } = mergeMarks(mine, [{ ...lane('a', 'Coach'), points: [1, 1, 2, 2] }, lane('b', 'Coach')], ['Goldy']);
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
  const got = mergeMarks(mine, [moved('a', 'Coach'), moved('b', 'Goldy'), lane('c', 'Sam')], ['', 'Goldy']);
  assert.deepEqual([got.added, got.changed, got.kept], [0, 1, 1]);
  assert.deepEqual(got.marks, [{ ...moved('a', 'Coach'), locked: true }, lane('b'), lane('c', 'Sam')]);
  assert.equal(mergedText(got), '1 line now as Coach changed it. Undo brings yours back. 1 line you drew stays as you have it');
  assert.equal(mergedText({ added: 2, changed: 2, kept: 0, from: ['Coach', 'Sam'] }), 'Added 2 lines. 2 lines now as others changed them. Undo brings yours back');
  assert.equal(mergedText({ added: 0, changed: 0, kept: 0, from: [] }), 'You already have those lines');
});

test('a line you sent under a name you don’t use any more is still yours', () => {
  const sent = [{ ...lane('a', 'Old Name'), points: [1, 1, 2, 2] }];
  assert.equal(mergeMarks([lane('a', 'Old Name')], sent, ['', 'Old Name']).kept, 1);
  assert.equal(mergeMarks([lane('a', 'Old Name')], sent, ['']).changed, 1);
});
