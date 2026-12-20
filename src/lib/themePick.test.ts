import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookById, themePick } from './look.ts';

// Goldy, Dec 20: "bunker colors match theme. Normally not checked. Leave the bunker colors alone when changing them."
test('picking a theme leaves bunker colors alone by default', () => {
  assert.deepEqual(themePick('dbs', {}), { viewStyle: 'dbs' });
  assert.deepEqual(themePick('dbs', { themeColors: false }), { viewStyle: 'dbs' });
});

test('with "Bunker colors match theme" on, the theme brings its colors', () => {
  const l = lookById('dbs');
  assert.deepEqual(themePick('dbs', { themeColors: true }), { viewStyle: 'dbs', bodyColor: l.body, capColor: l.cap });
});
