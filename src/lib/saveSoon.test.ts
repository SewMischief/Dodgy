import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSaver } from './saveSoon.ts';

test('a change made just before leaving the field is still saved (Dec 21)', () => {
  const saved: number[] = [];
  const s = makeSaver<number>((v) => saved.push(v), 300);
  s.later(1);
  s.now(); // leaving the field before the wait is over
  assert.deepEqual(saved, [1]);
});

test('quick changes are saved once, with the newest value', async () => {
  const saved: number[] = [];
  const s = makeSaver<number>((v) => saved.push(v), 20);
  s.later(1);
  s.later(2);
  s.later(3);
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(saved, [3]);
});

test('nothing waiting means leaving saves nothing extra', async () => {
  const saved: number[] = [];
  const s = makeSaver<number>((v) => saved.push(v), 10);
  s.later(1);
  await new Promise((r) => setTimeout(r, 30));
  s.now();
  s.now();
  assert.deepEqual(saved, [1]);
});

test('a deleted field is never saved again: not the waiting change, not on leaving, not a later one', async () => {
  const saved: number[] = [];
  const s = makeSaver<number>((v) => saved.push(v), 10);
  s.later(1);
  s.stop();
  s.now();
  s.later(2);
  s.now();
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(saved, []);
});

test('a save that didn’t land goes again at the next chance, unless there’s a newer one (AC’s T2, Dec 29)', async () => {
  const saved: number[] = [];
  let full = true;
  const s = makeSaver<number>(async (v) => !full && !!saved.push(v), 10);
  s.later(1);
  await new Promise((r) => setTimeout(r, 30));
  full = false;
  s.now(); // leaving the field
  assert.deepEqual(saved, [1]);
  full = true;
  s.later(2);
  s.now();
  full = false;
  s.later(3);
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(saved, [1, 3]);
});

test('saving right away says how it went, so nothing is called saved before it is', async () => {
  let room = false;
  const s = makeSaver(async (_: number) => room, 10);
  assert.equal(s.now(), undefined, 'nothing to save');
  s.later(1);
  assert.equal(await s.now(), false);
  room = true;
  s.later(2);
  assert.equal(await s.now(), true);
});
