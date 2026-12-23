import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { AUTO, defaultIn, defaultLayoutId, setDefaultLayout, stopDefault } from './defaultLayout.ts';
import { bgLayout } from './homeBg.ts';
import { TEAM_DEFAULT } from './teamDefault.ts';
import { readFileSync } from 'node:fs';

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

test("the team's default leads until this device picks its own", () => {
  assert.equal(defaultIn(all, null, 'a')?.id, 'a');
  assert.equal(defaultIn(all, 'b', 'a')?.id, 'b');
  assert.equal(defaultIn(all, 'gone', 'a')?.id, 'a', 'a deleted pick goes back to the team');
  assert.equal(defaultIn(all, AUTO, 'a'), undefined, 'Active tournament can be picked over it');
  assert.equal(defaultIn(all, null, 'gone'), undefined);
});

test("stopping the team's default sticks; stopping another goes back to the team's", () => {
  stopDefault('a', 'a');
  assert.equal(defaultLayoutId(), AUTO);
  stopDefault('b', 'a');
  assert.equal(defaultLayoutId(), null);
});

// Goldy (Dec 22): Field Day lets a person pick their own default; Dodgy's team default isn't theirs.
test('Field Day has a default to pick, with no team default behind it', () => {
  assert.equal(defaultIn(all, null, null), undefined);
  assert.equal(defaultIn(all, 'b', null)?.id, 'b');
  stopDefault('b', null);
  assert.equal(defaultLayoutId(), null);
  const shelf = readFileSync(new URL('../sandbox/SandboxScreen.tsx', import.meta.url), 'utf8');
  assert.match(shelf, /const TEAM = SOLO \? null : TEAM_DEFAULT;/);
  assert.doesNotMatch(shelf, /!SOLO && <button[^\n]*defaultWords/);
});

test("a layout picked earlier as Home's background carries over as the default", () => {
  assert.equal(bgLayout('{"kind":"layout","id":"wc26"}'), 'wc26');
  assert.equal(bgLayout('{"kind":"layout"}'), null);
  assert.equal(bgLayout('{"kind":"picture"}'), null);
  assert.equal(bgLayout(null), null);
});

test("the team's default comes with Dodgy, so every device has it", () => {
  const seeds = ['./nxlLayouts.ts', '../track/seedWorldCup2026.ts'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('');
  if (TEAM_DEFAULT) assert.ok(seeds.includes(`'${TEAM_DEFAULT}'`));
});
