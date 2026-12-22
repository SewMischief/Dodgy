import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Goldy's Dec 19 menu names: Show Layers, Options, Labels, Shot Dynamics, Make slide, Overhead View, and the layers.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const walk = read('./WalkColumn.tsx');
const editor = read('./Editor.tsx');
const v3 = read('./View3D.tsx');

test('the sections are Show Layers and Options', () => {
  assert.match(walk, /export const SHOW_LAYERS = 'Show Layers';/);
  assert.match(walk, /export const OPTIONS = 'Options';/);
  for (const src of [editor, v3]) assert.doesNotMatch(src, /title: '(Show|View)'/);
});

test('renamed items', () => {
  assert.match(walk, /label: 'Shot Dynamics'/);
  for (const src of [editor, v3]) {
    assert.match(src, /\['names', 'Labels', WALK_ICON\.names\]/);
    assert.match(src, /label: 'Make slide'/);
    assert.match(src, /bounce: 'Bounce Shots', lane: 'Shooting Lanes', breakout: 'Breakout Plan'/);
  }
  assert.match(v3, /label: 'Overhead View'/);
  assert.doesNotMatch(v3, /label: "Bird's-eye"/);
});

test('Minimap is handed over with Plan’s 3D layers (Fields moves it to Options: arrangeMenu)', () => {
  const show = v3.slice(v3.indexOf('title: SHOW_LAYERS'), v3.indexOf("title: 'Draw'"));
  assert.match(show, /miniItem/);
});

test('Plan and Review hand their options to the Dodgy menu (no floating Options card)', () => {
  assert.match(editor, /<FieldMenuContext\.Provider value=\{sandbox \? fieldMenu : dodgySections\}>/);
  assert.match(read('./DodgyMenu.tsx'), /<MenuSections sections=\{sections\}/);
});
