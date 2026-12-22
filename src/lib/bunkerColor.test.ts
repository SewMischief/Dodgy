import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { colorsOf, isSolid, setPalette, SOLID_GRAY } from './bunkerColors.ts';

test('Bunker color: Solid is one color (gray to start), Split is body and tops (Goldy, Dec 20)', () => {
  assert.ok(isSolid(SOLID_GRAY, SOLID_GRAY.toUpperCase()));
  assert.ok(!isSolid('#d71f26', '#1f6fd1'));
});

test('Split colors swap on mirrored twins past the 50 when Mirror colors is on', () => {
  setPalette('#d71f26', '#1f6fd1', true);
  assert.deepEqual(colorsOf({ x: 100, twinId: 't' }), { body: '#1f6fd1', cap: '#d71f26', swapped: true });
  assert.equal(colorsOf({ x: 40, twinId: 't' }).body, '#d71f26', 'our half keeps the field colors');
  setPalette('#d71f26', '#1f6fd1', false);
  assert.equal(colorsOf({ x: 100, twinId: 't' }).body, '#d71f26', 'off: no swap');
});

// Goldy (Dec 22): "sometimes we want to make individual bunkers change color, apart from the rest of the set, so I want
// that to be an option for all." A mirrored bunker used to ignore its own colors.
test('any bunker can have its own colors, mirrored or not; one with none uses the field colors', () => {
  setPalette('#d71f26', '#1f6fd1', true);
  assert.deepEqual(colorsOf({ x: 100, body: '#00ff00', cap: '#0000ff' }), { body: '#00ff00', cap: '#0000ff', swapped: false });
  assert.deepEqual(colorsOf({ x: 100, twinId: 't', body: '#00ff00', cap: '#0000ff' }), { body: '#00ff00', cap: '#0000ff', swapped: false });
  assert.equal(colorsOf({ x: 20, twinId: 't' }).body, '#d71f26');
  setPalette();
});

test('coloring one bunker never colors its mirrored twin', () => {
  const edit = readFileSync(new URL('./edit.ts', import.meta.url), 'utf8');
  const fn = edit.slice(edit.indexOf('export function updateBunker'), edit.indexOf('export function removeBunker'));
  assert.match(fn, /tp\.rot = m\.rot/);
  assert.doesNotMatch(fn, /body|cap/);
});

test('importing a field keeps each bunker’s own colors, and only real colors (Dec 22: import dropped them)', () => {
  const src = readFileSync(new URL('./importCheck.ts', import.meta.url), 'utf8');
  assert.match(src, /if \(isHex\(b\.body\)\) p\.body = b\.body;/);
  assert.match(src, /if \(isHex\(b\.cap\)\) p\.cap = b\.cap;/);
  assert.match(src, /const isHex = [^\n]*\^#\[0-9a-f\]\{6\}\$/);
});
