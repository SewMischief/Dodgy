import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Layout } from '../lib/types';
import type { Breakout } from './types';

const { loadLayout, saveLayout } = await import('../lib/store.ts');
const { copyBreakouts, loadBreakouts, saveBreakouts } = await import('./store.ts');
const { loadOurs } = await import('./ours.ts');
const { addSentBreakouts, codeToLayout, layoutFile, layoutToCode } = await import('../lib/share.ts');
const { copyToSandbox } = await import('../sandbox/store.ts');
const { fields } = await import('../plans/fields.ts');

const field = (id: string, more: Partial<Layout> = {}): Layout => ({ id, name: id, createdAt: 1, updatedAt: 1, bunkers: [], zones: [], ...more });
const bo = (id: string, team?: string, x = 40): Breakout => ({ id, layoutId: 'f', name: id, team, slots: [{ label: 'P1', steps: [{ beat: 1, x, y: 20 }] }], updatedAt: 1 });
const plan = { id: 'm', layer: 'breakout' as const, points: [3, 60, 40, 60] };

test('a copied field has the breakouts saved with it, as its own', async () => {
  await saveLayout(field('f', { marks: [plan] }));
  await saveBreakouts('f', [bo('a'), bo('b', 'Other Team')]);
  const copy = (await copyToSandbox('f'))!;
  assert.deepEqual((await loadBreakouts(copy)).map((b) => [b.id, b.layoutId]), [[`plan:${copy}`, copy], ['a', copy], ['b', copy]]);
  await copyBreakouts('none', 'empty');
  assert.deepEqual(await loadBreakouts('empty'), []);
});

test('a layout file or code brings our breakouts and never another team’s, and opening it twice adds nothing', async () => {
  await saveLayout(field('g'));
  await saveBreakouts('g', [bo('a'), bo('s', 'Seattle Uprising', 50), bo('b', 'Other Team', 60)]);
  const l = (await loadLayout('g'))!;
  const ours = await loadOurs('g');
  for (const text of [await layoutFile(l, ours).text(), layoutToCode(l, ours)]) {
    assert.doesNotMatch(text, /Other Team|"x": 60/);
    const got = codeToLayout(text);
    await saveLayout(got);
    await addSentBreakouts(got.id, text);
    await addSentBreakouts(got.id, text);
    assert.deepEqual((await loadBreakouts(got.id)).map((b) => b.id), ['a', 's']);
    // A changed one comes in beside the one here.
    await saveBreakouts(got.id, [bo('a', undefined, 99), bo('s', undefined, 50)]);
    await addSentBreakouts(got.id, text);
    assert.deepEqual((await loadBreakouts(got.id)).map((b) => b.slots[0].steps[0].x), [99, 50, 40]);
  }
  await addSentBreakouts('g', JSON.stringify({ bunkers: [], breakouts: [{ id: 'x' }, 5] }));
  assert.equal((await loadBreakouts('g')).length, 3, 'broken ones are left out');
});

test('our own breakout saved from a match goes with a team plan, and another team’s doesn’t', async () => {
  await saveLayout(field('h'));
  await saveBreakouts('h', [bo('a'), bo('s', 'Seattle Uprising'), bo('b', 'Other Team')]);
  const c = (await fields.read('h'))!.content as { breakouts: Breakout[] };
  assert.deepEqual(c.breakouts.map((b) => b.id), ['a', 's']);
});
