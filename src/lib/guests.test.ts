import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLD_MS, REFUSALS, isOpen, letIn, refusal } from './guests.ts';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

test('Dodgy stays locked until the logo is held for 10 full seconds, then stays open on that device', () => {
  assert.equal(HOLD_MS, 10_000);
  const s = mem();
  assert.equal(isOpen(s), false);
  letIn(s);
  assert.equal(isOpen(s), true);
});

test('a name saved by the old guest list does not open Dodgy', () => {
  const s = mem();
  s.setItem('dodgy:guest', JSON.stringify({ key: 'abc123', name: 'Goldy' }));
  assert.equal(isOpen(s), false);
  s.setItem('dodgy:guest', 'not json');
  assert.equal(isOpen(s), false);
});

test('each try at a name gets the next funny refusal, going round the list', () => {
  assert.equal(refusal(0), REFUSALS[0]);
  assert.equal(refusal(1), REFUSALS[1]);
  assert.equal(refusal(REFUSALS.length), REFUSALS[0]);
  assert.equal(new Set(REFUSALS).size, REFUSALS.length);
});
