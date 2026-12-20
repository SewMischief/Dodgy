import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMade, DATA_VERSION, made } from './version.ts';

test('copies from this version and from before stamps existed read fine', () => {
  assert.doesNotThrow(() => checkMade({ made: made() }));
  assert.doesNotThrow(() => checkMade({ dodgy: 'match' }));
  assert.doesNotThrow(() => checkMade(null));
});

test('a copy from a newer data version is refused in plain words', () => {
  assert.throws(() => checkMade({ made: { app: '2027.01.02.0300', data: DATA_VERSION + 1 } }), /newer Dodgy \(version 2027\.01\.02\.0300\)\. Update this device first/);
});

test('a copy from an older data version still reads', () => {
  assert.doesNotThrow(() => checkMade({ made: { app: 'x', data: 1 } }, 2));
});

test('the release number reads like v2.1 (Goldy, Dec 20)', async () => {
  const { RELEASE } = await import('./version.ts');
  assert.match(RELEASE, /^v\d+\.\d+(\.\d+)?$/);
});
