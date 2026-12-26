import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { teamAppUrl } from './logistics.ts';

const read = (f: string) => readFileSync(new URL(`../components/${f}`, import.meta.url), 'utf8');

// Goldy (Dec 23): a Team page on Home, "But I don't want to clutter the screen".
test('the team app is on the Team pages, and out of the Dodgy menu and Field Day', () => {
  assert.match(read('TeamScreen.tsx'), /teamAppUrl\(/);
  assert.doesNotMatch(read('DodgyMenu.tsx'), /LOGISTICS|teamAppUrl/);
});

// Goldy (Dec 25): "Any reason we can't put 'plan' into 'field'?" and "Make 'team' one of the 4 main ones now."
test('Home has four buttons: Field, Scout, Review, and Team', () => {
  const home = read('StartScreen.tsx');
  assert.deepEqual([...home.matchAll(/\{mode\('\w+', '(\w+)'/g)].map((m) => m[1]), ['Field', 'Scout', 'Review', 'Team']);
});

// Goldy (Dec 26): "These menus suck, and don't look like the rest of dodgy". The app is told to leave out its own header and tabs.
test('each Team page asks for its page of the team app, in the light or dark Dodgy is using', () => {
  assert.equal(teamAppUrl('expenses', false), 'https://logistics.sewmischief.com/?dodgy=light#expenses');
  assert.equal(teamAppUrl('team', true), 'https://logistics.sewmischief.com/?dodgy=dark#team');
});
