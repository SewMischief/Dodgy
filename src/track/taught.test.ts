import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { clear, set } = await import('idb-keyval');
const { loadBreakouts, saveBreakouts, saveOften } = await import('./store.ts');
const { taughtOn } = await import('./taught.ts');
const { cleanBreakouts } = await import('./breakoutFile.ts');
const { fields } = await import('../plans/fields.ts');

const run = { id: 'a', layoutId: 'l', name: 'A', updatedAt: 1, slots: [{ label: 'P1', steps: [{ beat: 1, x: 22, y: 98, path: [3, 46, 22, 98], shots: [{ a: 1, b: 1, tx: 120, ty: 80, still: true, fan: 80 }] }] }] };
beforeEach(async () => {
  await clear();
  await set('layout:l', { id: 'l', name: 'L', createdAt: 1, updatedAt: 1, bunkers: [], zones: [], notes: [], marks: [{ id: 'm', layer: 'breakout', color: '#f0f', points: [4, 50, 12, 40, 20, 30] }] });
  await saveBreakouts('l', [run]);
});

test('the AI runs only what was picked, and Plan’s can be picked too', async () => {
  assert.equal((await taughtOn('l')).lessons.length, 0);
  await saveOften('l', 'a', 2);
  await saveOften('l', 'plan:l', 1);
  assert.deepEqual((await loadBreakouts('l')).map((b) => b.ai), [1, 2]);
  assert.equal((await taughtOn('l')).lessons.length, 2);
  // Saving the others leaves Plan's as it was picked.
  await saveBreakouts('l', (await loadBreakouts('l')).filter((b) => b.id !== 'a'));
  assert.deepEqual((await loadBreakouts('l')).map((b) => b.ai), [1]);
  await saveOften('l', 'plan:l', undefined);
  assert.equal((await taughtOn('l')).lessons.length, 0);
});

test('what’s sent keeps the fans but not how often, and a newer team plan leaves yours alone', async () => {
  await saveOften('l', 'a', 2);
  const [sent] = cleanBreakouts([{ ...run, ai: 0 }]);
  assert.ok(!('ai' in sent));
  assert.equal(sent.slots[0].steps[0].shots![0].fan, 80);
  await fields.write('l', 'L', { bunkers: [], zones: [], marks: [], notes: [], breakouts: [sent] } as never);
  assert.equal((await loadBreakouts('l')).find((b) => b.id === 'a')!.ai, 2);
});
