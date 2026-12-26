import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f: string) => readFileSync(new URL(`../components/${f}`, import.meta.url), 'utf8');

// Goldy (Dec 23): a Team page on Home, "But I don't want to clutter the screen".
test('Messages, Logistics, and Expenses are on the Team page, and out of the Dodgy menu and Field Day', () => {
  assert.match(read('TeamScreen.tsx'), /<MessagesRow \/>[\s\S]*<LogisticsRow \/>[\s\S]*<ExpensesRow \/>/);
  assert.doesNotMatch(read('DodgyMenu.tsx'), /ExpensesRow|LogisticsRow/);
  assert.match(read('StartScreen.tsx'), /mode\('team', 'Team', p\.onTeam\)/);
});

// Goldy (Dec 25): "It's still trying to link externally".
test('Expenses opens our own list inside Dodgy', () => {
  assert.match(read('LogisticsRow.tsx'), /name="Expenses"[^\n]*src=\{LOGISTICS \+ '#expenses'\}/);
});
