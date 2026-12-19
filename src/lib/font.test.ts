import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LOOKS } from './look.ts';

const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
const { fontId, setFont, uiFont } = await import('./font.ts');

test('Lexend is the font until Public Sans is picked, and the pick is kept', () => {
  assert.equal(fontId(), 'lexend');
  assert.match(uiFont(), /^'Lexend'/);
  setFont('publicsans');
  assert.equal(fontId(), 'publicsans');
  assert.match(uiFont(), /^'Public Sans'/);
  assert.equal(mem.get('dodgy:font'), 'publicsans');
  setFont('lexend');
});

test('every theme paints bunker numbers in the app font', () => {
  for (const l of LOOKS) assert.match(l.numberFont, /\{f\}/, l.id);
});

test('no stylesheet names a font of its own (all text uses --app-font, except code)', () => {
  const files: string[] = [];
  const walk = (d: string) => readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.css') && files.push(join(d, e.name))));
  walk('src');
  for (const f of files) {
    if (f.endsWith('fonts.css')) continue;
    const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(css, /system-ui|apple-system|Georgia|Avenir|Helvetica|Arial|Iowan|\bserif\b/, f);
  }
});
