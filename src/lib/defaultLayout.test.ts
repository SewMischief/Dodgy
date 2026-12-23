import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { defaultIn, defaultLayoutId, setDefaultLayout } from './defaultLayout.ts';
import { bgLayout } from './homeBg.ts';

const kept = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
};
beforeEach(() => kept.clear());
const all = [{ id: 'a' }, { id: 'b' }];

test('with no default picked, everything follows the active tournament', () => {
  assert.equal(defaultIn(all), undefined);
});

test('the default is kept until it changes', () => {
  setDefaultLayout('b');
  assert.equal(defaultIn(all)?.id, 'b');
  setDefaultLayout('a');
  assert.equal(defaultIn(all)?.id, 'a');
  setDefaultLayout(null);
  assert.equal(defaultLayoutId(), null);
});

test('a deleted default counts as none picked', () => {
  setDefaultLayout('gone');
  assert.equal(defaultIn(all), undefined);
});

test("a layout picked earlier as Home's background carries over as the default", () => {
  assert.equal(bgLayout('{"kind":"layout","id":"wc26"}'), 'wc26');
  assert.equal(bgLayout('{"kind":"layout"}'), null);
  assert.equal(bgLayout('{"kind":"picture"}'), null);
  assert.equal(bgLayout(null), null);
});
