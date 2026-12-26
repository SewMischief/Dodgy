import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f: string) => readFileSync(new URL(`../components/${f}`, import.meta.url), 'utf8');

// Goldy (Dec 23): a Team page on Home, "But I don't want to clutter the screen".
test('Messages, Logistics, and Expenses are on the Team page, and out of the Dodgy menu and Field Day', () => {
  assert.match(read('TeamScreen.tsx'), /<MessagesRow \/>[\s\S]*<LogisticsRow \/>[\s\S]*<ExpensesRow \/>/);
  assert.doesNotMatch(read('DodgyMenu.tsx'), /ExpensesRow|LogisticsRow/);
});

// Goldy (Dec 25): "Any reason we can't put 'plan' into 'field'?" and "Make 'team' one of the 4 main ones now."
test('Home has four buttons: Field, Scout, Review, and Team', () => {
  const home = read('StartScreen.tsx');
  assert.deepEqual([...home.matchAll(/\{mode\('\w+', '(\w+)'/g)].map((m) => m[1]), ['Field', 'Scout', 'Review', 'Team']);
});

// Goldy (Dec 25): "It's still trying to link externally".
test('Expenses opens our own list inside Dodgy', () => {
  assert.match(read('LogisticsRow.tsx'), /name="Expenses"[^\n]*src=\{LOGISTICS \+ '#expenses'\}/);
});
