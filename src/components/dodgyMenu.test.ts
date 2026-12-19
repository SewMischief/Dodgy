import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Goldy (Dec 18): "We should put fields as a main menu item in dodgy."
test('Fields is in the menu’s Go to row, not folded under More', () => {
  const src = readFileSync(new URL('./DodgyMenu.tsx', import.meta.url), 'utf8');
  const shared = src.slice(src.indexOf('export function DodgyShared'), src.indexOf('export function FieldDayShared'));
  const goto = shared.slice(shared.indexOf('dm-goto'), shared.indexOf('fm-fold'));
  const more = shared.slice(shared.indexOf('dm-more'));
  assert.match(goto, /tile\('sandbox', 'Fields'\)/);
  assert.doesNotMatch(more, /tile\('sandbox'/);
});
