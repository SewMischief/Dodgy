import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hiddenCount, readHidden, toggled, visible, writeHidden } from './hidden.ts';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const teams = [{ k: 'a' }, { k: 'b' }, { k: 'c' }];
const id = (t: { k: string }) => t.k;

test('eye: hidden teams are saved on this device and read back', () => {
  const s = mem();
  assert.equal(readHidden(s, 'teams').size, 0);
  writeHidden(s, 'teams', new Set(['b']));
  assert.deepEqual([...readHidden(s, 'teams')], ['b']);
  assert.equal(readHidden(s, 'other').size, 0);
});

test('eye: a broken saved value reads as nothing hidden', () => {
  const s = mem();
  s.setItem('dodgy:hidden:teams', '{oops');
  assert.equal(readHidden(s, 'teams').size, 0);
});

test('eye: tapping hides, tapping again brings it back', () => {
  const h = toggled(new Set(), 'a');
  assert.ok(h.has('a'));
  assert.ok(!toggled(h, 'a').has('a'));
});

test('eye: hidden things leave the list, but show while picking or searching', () => {
  const h = new Set(['b']);
  assert.deepEqual(visible(teams, id, h, false, false).map(id), ['a', 'c']);
  assert.deepEqual(visible(teams, id, h, true, false).map(id), ['a', 'b', 'c']);
  assert.deepEqual(visible(teams, id, h, false, true).map(id), ['a', 'b', 'c']);
  assert.equal(hiddenCount(teams, id, h), 1);
  assert.equal(hiddenCount(teams, id, new Set(['zz'])), 0);
});
