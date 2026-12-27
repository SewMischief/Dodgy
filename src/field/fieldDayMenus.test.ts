import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Goldy (Dec 24): "I'd ideally like fieldday and the 'field' section of dodgy to be the exact same." One menu, one
// App settings, and one field screen for both; a second copy is how they drifted apart.
test('Field Day has Dodgy’s own menu and App settings, on its field and on every other page', () => {
  assert.match(read('../sandbox/FieldMenu.tsx'), /<DodgyShared onClose=\{onClose\} fold=\{fold\} onFold=\{setFold\} \/>/);
  assert.doesNotMatch(read('../components/DodgyMenu.tsx'), /FieldDayShared/);
  const app = read('./FieldApp.tsx');
  assert.match(app, /<DodgyMenu \/>/);
  for (const p of ['LibraryScreen', 'RulesScreen', 'ProfileScreen']) assert.match(app, new RegExp(`<${p} `), p);
  // The font pick shows in ThemePop only when the app hands over setFont: Field Day does.
  assert.match(app, /\.\.\.fontPick/);
});

test('Dodgy’s event fields open on the Fields screen, like Field Day’s', () => {
  const screen = read('../sandbox/SandboxScreen.tsx');
  assert.match(screen, /event: isEvent\(open\.id\)/);
  assert.doesNotMatch(screen, /onEventField/);
  const app = read('../App.tsx');
  const go = app.slice(app.indexOf('async function openField('), app.indexOf('function goTab('));
  assert.doesNotMatch(go, /name: 'editor'/);
});

test('an event’s field stays safe there: locked once saved, no Delete, and Walk and Play never move its bunkers', () => {
  const ed = read('../components/Editor.tsx');
  assert.match(ed, /const locked = !unlocked && eventField && fieldLocked\(layout\);/);
  assert.match(ed, /grab=\{!eventField && !sandbox\.copyFirst && inWalk/);
  assert.match(read('../sandbox/SandboxScreen.tsx'), /onRemove: isEvent\(open\.id\) \|\| team \? undefined/);
});

// Files Field Day made were stamped "dev" (found Dec 24).
test('Field Day stamps its files with its build, like Dodgy', () => {
  const cfg = read('../../vite.config.ts');
  assert.match(cfg.slice(cfg.indexOf('const field = '), cfg.indexOf('const dodgy = ')), /define: \{ __APP_VERSION__/);
});

// Goldy (Dec 18): "Put the dodgy logo menu back." "On fieldday": the round Dodgy logo, not a plain ☰.
test('Field Day’s field menu wears the Dodgy logo button', () => {
  const fm = read('../sandbox/FieldMenu.tsx');
  assert.match(fm, /<DodgyButton onClick=\{\(\) => setOpen\(!open\)\}/);
  assert.doesNotMatch(fm, /className="fm-btn"/);
});
