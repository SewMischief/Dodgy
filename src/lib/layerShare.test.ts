import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Mark } from './types.ts';

const { authorsOf, byShown, creditMarks, mergedText, mergeMarks, timedMarks } = await import('./layerShare.ts');
const { plainMarks } = await import('./marks.ts');
const { codeToLayout, layersFile, layersFromText, layoutToCode } = await import('./share.ts');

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
  assert.deepEqual(plainMarks(got.marks), [{ ...moved('a', 'Coach'), locked: true }, lane('b'), lane('c', 'Sam')]);
  assert.equal(mergedText(got), '1 line now as Coach changed it. Undo brings yours back. 1 line you drew stays as you have it');
  assert.equal(mergedText({ added: 2, updated: 0, changed: 2, kept: 0, older: 0, from: ['Coach', 'Sam'] }), 'Added 2 lines. 2 lines now as others changed them. Undo brings yours back');
  assert.equal(mergedText({ added: 0, updated: 0, changed: 0, kept: 0, older: 0, from: [] }), 'You already have those lines');
});

test('a line you sent under a name you don’t use any more is still yours', () => {
  const sent = [{ ...lane('a', 'Old Name'), points: [1, 1, 2, 2] }];
  assert.equal(mergeMarks([lane('a', 'Old Name')], sent, ['', 'Old Name']).kept, 1);
  assert.equal(mergeMarks([lane('a', 'Old Name')], sent, ['']).changed, 1);
});

const T = Date.now() - 1000;
const to = (x: number, at?: number, id = 'a') => ({ ...lane(id, 'Goldy'), points: [0, 0, x, 10], ...(at && { at: T + at }) });
const me = ['Goldy'];
const told = (g: ReturnType<typeof mergeMarks>) => [g.updated, g.changed, g.kept, g.older];

test('your other device takes a line you moved, and never loses one you drew or moved there (Dec 29)', () => {
  const next = mergeMarks(mergeMarks([to(1, 0, 'phone')], [to(10, 1)], me).marks, [to(20, 2)], me);
  assert.deepEqual(told(next), [1, 0, 0, 0]);
  assert.deepEqual(next.marks.map((m) => m.points[2]), [1, 20]);
  assert.equal(mergedText(next), 'Updated 1 line. Undo brings the old one back');
  // Moved on the iPhone since: that stays. So does one drawn there.
  const moved = next.marks.map((m) => ({ ...m, points: [0, 0, 55, 10] }));
  const kept = mergeMarks(moved, [to(30, 3), to(30, 3, 'phone')], me);
  assert.deepEqual(told(kept), [0, 0, 2, 0]);
  assert.deepEqual(kept.marks, moved);
  // Back on the iPad, its own line stays, even when the iPhone's file is the same as what's there.
  const pad = mergeMarks([to(20)], [to(20, 2)], me).marks;
  assert.deepEqual(told(mergeMarks(pad, [to(10, 3)], me)), [0, 0, 1, 0]);
});

test('an older file never puts an older line back (check of PR 358)', () => {
  const here = mergeMarks([], [to(20, 2)], me).marks;
  const old = mergeMarks(here, [to(10, 1)], me);
  assert.deepEqual(told(old), [0, 0, 0, 1]);
  assert.equal(old.marks[0].points[2], 20);
  assert.equal(mergedText(old), '1 line here is newer, so it stays');
  // A file from an older Dodgy doesn't say when, so the line here stays, as before.
  assert.deepEqual(told(mergeMarks(here, [to(10)], me)), [0, 0, 1, 0]);
  // One drawn before lines had times takes the first move that has one.
  assert.deepEqual(told(mergeMarks(mergeMarks([], [to(20)], me).marks, [to(30, 5)], me)), [1, 0, 0, 0]);
  // The same line sent again later is as new as that file.
  const again = mergeMarks(here, [to(20, 4)], me).marks;
  assert.deepEqual(told(mergeMarks(again, [to(10, 3)], me)), [0, 0, 0, 1]);
  // Someone else's too.
  const coach = (m: Mark) => ({ ...m, by: 'Coach' });
  assert.deepEqual(told(mergeMarks(here.map(coach), [coach(to(10, 1))], me)), [0, 0, 0, 1]);
  // A clock that's ahead doesn't keep later changes out.
  const file = JSON.stringify({ kind: 'dodgy-layers', marks: [{ ...to(20), at: Date.now() + 1e9 }] });
  assert.ok(layersFromText(file)[0].at! <= Date.now());
});

test('a line has the time it was last changed, not when it was sent', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const field = (marks: Mark[]) => ({ id: 'l', name: 'L', createdAt: 1, updatedAt: 1, bunkers: [], zones: [], marks });
  const send = async (marks: Mark[]) => layersFromText(await layersFile(field(marks), 'Goldy').text());
  const move = (marks: Mark[], x: number) => (t.mock.timers.tick(1000), timedMarks(marks, marks.map((m) => ({ ...m, points: [0, 0, x, 10] }))));
  const ipad = timedMarks([], [to(10)]);
  const first = await send(ipad);
  // Moved here, saved to Files, and opened from there: neither the older file nor the iPad's old line sent again goes over it.
  const phone = codeToLayout(layoutToCode(field(move(mergeMarks([], first, me).marks, 20)))).marks!;
  t.mock.timers.tick(1000);
  assert.deepEqual(told(mergeMarks(phone, first, me)), [0, 0, 0, 1]);
  assert.deepEqual(told(mergeMarks(phone, await send(ipad), me)), [0, 0, 0, 1]);
  assert.deepEqual(told(mergeMarks(phone, await send(move(ipad, 30)), me)), [1, 0, 0, 0]);
  // Moving one, then Undo, is a change too. A line that's as it came in keeps its time, and one from a clock that's ahead still gets a later one.
  const back = move(move(ipad, 30), 10);
  assert.equal(back[0].at, Date.now());
  assert.equal(timedMarks(move(phone, 5), phone)[0].at, phone[0].at);
  assert.equal(timedMarks([to(1, 5)], [to(2)])[0].at, T + 6);
});

test('a field sent as a layout file takes newer lines too, and how a line came in never leaves the device', async () => {
  const l = { id: 'l', name: 'L', createdAt: 1, updatedAt: 1, bunkers: [], zones: [], marks: [lane('a', 'Goldy')] };
  const got = codeToLayout(layoutToCode(l));
  assert.equal(mergeMarks(got.marks!, [{ ...lane('a', 'Goldy'), points: [0, 0, 30, 30], at: Date.now() }], ['Goldy']).updated, 1);
  assert.ok(got.marks![0].got);
  assert.ok(!(await layersFile(got, 'Goldy').text()).includes('"got"'));
  assert.ok(!Buffer.from(layoutToCode(got).split(':')[1], 'base64').toString().includes('"got"'));
});
