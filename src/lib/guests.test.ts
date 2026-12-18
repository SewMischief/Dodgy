import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { GUESTS, HOLD_MS, letIn, nameKey, signIn, signedIn } from './guests.ts';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

test('Goldy is on the guest list from the first build, so they can never be locked out', async () => {
  assert.ok(GUESTS.includes(await nameKey('Goldy')));
});

test('only approved names open Dodgy, once per device; case and extra spaces don’t matter', async () => {
  const list = [await nameKey('Nick Last')];
  const s = mem();
  assert.equal(signedIn(s, list), null);
  assert.equal(await signIn('Someone Else', s, list), null);
  assert.equal(signedIn(s, list), null);
  const g = await signIn('  nick   LAST ', s, list);
  assert.equal(g?.name, 'nick LAST');
  assert.deepEqual(signedIn(s, list), g);
  // Taking the name off the list locks that device again.
  assert.equal(signedIn(s, []), null);
});

test('the add-a-name script makes the same key as the app', async () => {
  const line = execFileSync('node', ['scripts/guest-key.mjs', 'Nick', 'Last']).toString();
  assert.ok(line.includes(await nameKey('nick last')));
  assert.ok(line.includes('// Nick Last'));
});

test('holding the logo for 10 full seconds opens Dodgy on that device, with no name', () => {
  assert.equal(HOLD_MS, 10_000);
  const s = mem();
  assert.equal(signedIn(s, []), null);
  letIn(s);
  assert.equal(signedIn(s, [])?.name, '');
});
