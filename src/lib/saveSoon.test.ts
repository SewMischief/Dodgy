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
