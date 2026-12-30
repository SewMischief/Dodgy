import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../../scripts/test-device.mjs';
import { removeWords } from './removeWords.ts';

const { deleteField } = await import('./store.ts');
const { loadLayout, saveLayout } = await import('../lib/store.ts');
const { loadFieldView, saveFieldView } = await import('./fieldView.ts');
const { loadOpps, saveOpps } = await import('../lib/oppStore.ts');
const { setSim } = await import('../lib/shotSimStore.ts');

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

// Dec 29: starting Field Day's example over left the opps and the shot sim standing on it.
test('a deleted field takes its opps, its shot sim, and its 3D picture with it, and no other field’s', async () => {
  for (const id of ['gone', 'kept']) {
    await saveLayout({ id, name: id, createdAt: 1, updatedAt: 1, bunkers: [], zones: [] });
    await saveFieldView(id, 'jpeg');
    saveOpps(id, [{ id: 'o', x: 10, y: 20, on: true }] as unknown as Parameters<typeof saveOpps>[1]);
    setSim(id, { x: 1, y: 2, height: 4, tx: 50, ty: 60, th: 4, spread: 1 } as Parameters<typeof setSim>[1]);
  }
  const keys = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).sort();
  assert.deepEqual(keys(), ['dodgy:opps:gone', 'dodgy:opps:kept', 'dodgy:shot-sim:gone', 'dodgy:shot-sim:kept']);
  await deleteField('gone');
  assert.equal(await loadLayout('gone'), undefined);
  assert.equal(await loadFieldView('gone'), undefined);
  assert.deepEqual(keys(), ['dodgy:opps:kept', 'dodgy:shot-sim:kept']);
  assert.equal(loadOpps('kept').length, 1);
  assert.equal(await loadFieldView('kept'), 'jpeg');
});
