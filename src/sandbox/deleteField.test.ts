import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { removeWords } from './removeWords.ts';

// Goldy (Dec 21): "Need to be able to delete fields on fieldday, in build."
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('a field is deleted; a built-in example starts over instead', () => {
  assert.equal(removeWords('Mine', false).ok, 'Delete');
  assert.match(removeWords('Mine', false).message, /“Mine”/);
  const ex = removeWords('World Cup 2026', true);
  assert.equal(ex.ok, 'Start over');
  assert.doesNotMatch(ex.title + ex.message + ex.menu, /delete/i);
});

test('the field menu offers Delete in Build only', () => {
  assert.match(read('../components/Editor.tsx'), /onRemove=\{fieldMake && sandbox\.onRemove \?/);
  assert.match(read('./FieldMenu.tsx'), /onRemove && /);
});

test('Build stops saving the field before it is deleted, so it can’t come back', () => {
  assert.match(read('../components/Editor.tsx'), /saver\.stop\(\);\s*sandbox\.onRemove\?\.\(\)/);
});
