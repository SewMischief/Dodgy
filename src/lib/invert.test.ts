import { test } from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) } });
// Saved by someone else's app when the file loads, and gone by its first use (Field Day splits its saves from Dodgy's in between).
saved.set('dodgy:invert', '{"lookX":true}');
const { INVERTS, inverted, setInverted, sign } = await import('./invert.ts');
saved.clear();

test('every control starts the normal way, read at first use and not as the file loads', () => {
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
