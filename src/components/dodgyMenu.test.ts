import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./DodgyMenu.tsx', import.meta.url), 'utf8');
const shared = src.slice(src.indexOf('export function DodgyShared'), src.indexOf("/** The app's one menu"));

// Goldy (Dec 19): "Instead of switching between plan/scout/review/fields, just have the user go back to the Home Screen".
test('the menu has no section switching: no Plan, Scout, or Review in it', () => {
  assert.doesNotMatch(shared, /tile\('(plan|live|review)'/);
  assert.doesNotMatch(shared, /dm-goto/);
});

// Goldy (Dec 26) crossed Fields out of App settings: the shelf's way in is Field on Home, then Switch › All fields.
test('Library, Rules, and Profile live under App settings, and Fields is reached from a field', () => {
  const other = shared.slice(shared.indexOf('dm-more'));
  for (const k of ['library', 'rules', 'profile']) assert.match(other, new RegExp(`tile\\('${k}'`));
  assert.doesNotMatch(shared, /tile\('sandbox'/);
  assert.match(readFileSync(new URL('../sandbox/FieldMenu.tsx', import.meta.url), 'utf8'), /onAll\)\}>All fields</);
});

// Goldy (Dec 19): "Remove refresh and ? Icons- just the expand one."
test('App settings, the same name as in Field Day, has just its name and the arrow', () => {
  assert.equal(src.split('<b>App settings</b>').length, 2);
  const head = shared.slice(shared.indexOf('dm-other'), shared.indexOf('dm-more'));
  assert.doesNotMatch(head, /<small>/);
});

test('Home is a round button beside the logo while the menu is open', () => {
  assert.match(src, /export function HomeBubble/);
  assert.match(src, /<HomeBubble onClose=\{onClose\} \/>/);
});

// Goldy (Dec 26): "Make the top stuff come out of the dodgy menu, sideways." and "We want consistency".
test('the pages inside Prep, Live, and Review are round buttons after Home, not a row along the top', () => {
  assert.match(src, /<HomeBubble onClose=\{onClose\} \/>\s*\{nav\.tabs && <Bubbles list=\{nav\.tabs\}/);
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /value=\{\{ current: place, go: goMenu, tabs, openNote, plans: /);
  assert.doesNotMatch(app, /<nav|ModeTabs/);
});

// Goldy's marked-up screenshot (Dec 26): no Default layout or Home screen, Show the name first, Background as a dropdown.
test('Home’s own part of the menu is Show the name, then Background folded to one row', () => {
  const home = src.slice(src.indexOf('{!SOLO && onHome && ('), src.indexOf('<DodgyShared', src.indexOf('{!SOLO && onHome && (')));
  assert.doesNotMatch(home, /<h3>/);
  assert.match(home, /Show the name[\s\S]*<HomeBgPick open=\{fold === 'bg'\}/);
});
