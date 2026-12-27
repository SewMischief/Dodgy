import { test } from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) } });
const { INVERTS, inverted, setInverted, sign } = await import('./invert.ts');

test('every control starts the normal way', () => {
  for (const { key } of INVERTS) {
    assert.equal(inverted(key), false);
    assert.equal(sign(key), 1);
  }
});

test('each one flips by itself, is saved, and flips back', () => {
  for (const { key } of INVERTS) {
    setInverted(key, true);
    assert.deepEqual(INVERTS.filter((i) => sign(i.key) === -1).map((i) => i.key), [key]);
    assert.equal(JSON.parse(saved.get('dodgy:invert')!)[key], true);
    setInverted(key, false);
    assert.equal(sign(key), 1);
  }
});
