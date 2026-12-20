import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Goldy (Dec 18): "I want to switch themes. But can't" in Field Day. Its pages hid the Theme button (Dodgy's side
// bar rule) and its field menu had no More. These keep both from going missing again.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('Field Day pages keep their Theme button', () => {
  assert.match(read('./FieldApp.tsx'), /className="app-shell solo"/);
  const css = read('../styles.css');
  assert.doesNotMatch(css, /^\.app-main \.home-btn, \.app-main \.theme-btn/m);
  assert.match(css, /\.app-shell:not\(\.solo\) \.app-main :is\(\.home-btn, \.theme-btn, \.theme-corner-btn\) \{ display: none !important; \}/);
});

test('Field Day’s field menu has Theme (with the font pick), Guide, and Refresh site', () => {
  const menu = read('../components/DodgyMenu.tsx');
  const fd = menu.slice(menu.indexOf('export function FieldDayShared'), menu.indexOf('export default function DodgyMenu'));
  for (const w of ['Theme', 'Guide', 'Refresh site', '<ThemePop']) assert.ok(fd.includes(w), w);
  assert.match(read('../sandbox/FieldMenu.tsx'), /inDodgy \? <DodgyShared onClose=\{onClose\} fold=\{fold\} onFold=\{setFold\} \/> : <FieldDayShared onClose=\{onClose\} fold=\{fold\} onFold=\{setFold\} \/>/);
  // The font pick shows in ThemePop only when the app hands over setFont: Field Day does.
  assert.match(read('./FieldApp.tsx'), /\.\.\.fontPick/);
});

// Goldy (Dec 18): "Put the dodgy logo menu back." "On fieldday": the round Dodgy logo, not a plain ☰.
test('Field Day’s field menu wears the Dodgy logo button', () => {
  const fm = read('../sandbox/FieldMenu.tsx');
  assert.match(fm, /<DodgyButton onClick=\{\(\) => setOpen\(!open\)\}/);
  assert.doesNotMatch(fm, /className="fm-btn"/);
});
