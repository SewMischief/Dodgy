import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./DodgyMenu.tsx', import.meta.url), 'utf8');
const shared = src.slice(src.indexOf('export function DodgyShared'), src.indexOf('export function FieldDayShared'));

// Goldy (Dec 19): "Instead of switching between plan/scout/review/fields, just have the user go back to the Home Screen".
test('the menu has no section switching: no Plan, Scout, or Review in it', () => {
  assert.doesNotMatch(shared, /tile\('(plan|live|review)'/);
  assert.doesNotMatch(shared, /dm-goto/);
});

// Dodgy's review (Dec 20): the Fields shelf needs a way in once Go to leaves.
test('Fields, Library, Rules, and Profile live under App settings', () => {
  const other = shared.slice(shared.indexOf('dm-more'));
  for (const k of ['sandbox', 'library', 'rules', 'profile']) assert.match(other, new RegExp(`tile\\('${k}'`));
});

// Goldy (Dec 19): "Remove refresh and ? Icons- just the expand one."
test('App settings, the same name as in Field Day, has just its name and the arrow', () => {
  assert.equal(src.split('<b>App settings</b>').length, 3);
  const head = shared.slice(shared.indexOf('dm-other'), shared.indexOf('dm-more'));
  assert.doesNotMatch(head, /<small>/);
});

test('Home is a round button beside the logo while the menu is open', () => {
  assert.match(src, /export function HomeBubble/);
  assert.match(src, /<HomeBubble onClose=\{onClose\} \/>/);
});
