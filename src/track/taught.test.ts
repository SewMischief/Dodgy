import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { clear, set } = await import('idb-keyval');
const { loadBreakouts, saveBreakouts, saveInTurns } = await import('./store.ts');
const { taughtOn } = await import('./taught.ts');
const { cleanBreakouts } = await import('./breakoutFile.ts');
const { fields } = await import('../plans/fields.ts');

const run = { id: 'a', layoutId: 'l', name: 'A', updatedAt: 1, slots: [{ label: 'P1', steps: [{ beat: 1, x: 22, y: 98, path: [3, 46, 22, 98], shots: [{ a: 1, b: 1, tx: 120, ty: 80, still: true, fan: 80 }] }] }] };
const marks = [
  { id: 'm', layer: 'breakout', color: '#f0f', points: [4, 50, 12, 40, 20, 30] },
  { id: 'n', layer: 'lane', points: [20, 31, 115, 40] },
  { id: 'o', layer: 'lane', points: [4, 70, 110, 30] },
  { id: 'far', layer: 'lane', points: [60, 100, 110, 30] },
];
const layout = { id: 'l', name: 'L', createdAt: 1, updatedAt: 1, bunkers: [], zones: [], notes: [], marks };
beforeEach(async () => {
  await clear();
  await set('layout:l', layout);
  //, name: 'L', createdAt: 1, updatedAt: 1, bunkers: [], zones: [], notes: [], marks });
  await saveBreakouts('l', [run]);
});

const on = async () => (await taughtOn('l')).lessons.map((l) => [l.name, l.on]);

test('ours take turns unless switched off, and another team’s only when switched on', async () => {
  assert.deepEqual(await on(), [['From Plan', true], ['A', true]]);
  await saveInTurns('l', 'a', false);
  await saveInTurns('l', 'plan:l', false);
  assert.deepEqual(await on(), [['From Plan', false], ['A', false]]);
  await saveInTurns('l', 'plan:l', true);
  await saveBreakouts('l', [{ ...run, team: 'Red Legion' }]);
  assert.deepEqual(await on(), [['From Plan', true], ['A', false]]);
  await saveInTurns('l', 'a', true);
  assert.deepEqual(await on(), [['From Plan', true], ['A', true]]);
});

test('breakouts made in Teach the AI still run, with the fans they were drawn with', async () => {
  const [shot] = run.slots[0].steps[0].shots;
  const old = [0, 1, 2].map((ai) => ({ ...run, id: 'old' + ai, name: 'Old ' + ai, ai, slots: [{ label: 'P1', steps: [{ ...run.slots[0].steps[0], shots: [shot, { a: 0.2, b: 0.6, tx: 100, ty: 90 }] }] }] }));
  await set('track:breakouts:l', [...old, run]);
  await set('track:plan-ai:l', 2);
  assert.deepEqual(await on(), [['From Plan', true], ['Old 0', true], ['Old 1', true], ['Old 2', true], ['A', true]]);
  for (const l of (await taughtOn('l')).lessons.slice(1, 4)) {
    const [go, stand] = l.slots[0];
    assert.equal(go.k === 'run' && go.shots[0].fan, 50); // never changed there, so it was the usual width
    assert.equal(stand.k === 'shoot' && stand.fan, 80);
  }
  // Switched off here, they keep them.
  await saveInTurns('l', 'old1', false);
  const now = (await loadBreakouts('l')).find((b) => b.id === 'old1')!;
  assert.equal(now.ai, false);
  assert.deepEqual(now.slots[0].steps[0].shots!.map((s) => s.fan), [80, 50]);
});

test('Plan’s lanes go to whoever starts them, and one from the box is a player who stays there', async () => {
  const [plan] = (await taughtOn('l')).lessons;
  assert.equal(plan.slots.length, 5);
  // In order across the box: the runner at 50, then the shooter at 70.
  const [runs, stays] = plan.slots;
  assert.deepEqual(stays, [{ k: 'shoot', beat: 1, t: 0.8, to: [110, 30], fan: 0 }]);
  assert.deepEqual(runs.map((d) => d.k), ['run', 'shoot']);
  assert.deepEqual(runs[1].k === 'shoot' && runs[1].to, [115, 40]);
});

test('drawn from the right end, it comes out the same', async () => {
  const left = (await taughtOn('l')).lessons[0];
  await set('layout:l', { ...(layout as object), marks: marks.map((m) => ({ ...m, points: m.points.map((v, i) => (i % 2 ? v : 150 - v)) })) });
  assert.deepEqual((await taughtOn('l')).lessons[0], left);
});

test('what’s sent keeps the fans but not whose turn it is, and a newer team plan leaves yours alone', async () => {
  await saveInTurns('l', 'a', false);
  const [sent] = cleanBreakouts([{ ...run, ai: 0 }]);
  assert.ok(!('ai' in sent));
  assert.equal(sent.slots[0].steps[0].shots![0].fan, 80);
  await fields.write('l', 'L', { bunkers: [], zones: [], marks: [], notes: [], breakouts: [sent] } as never);
  assert.equal((await loadBreakouts('l')).find((b) => b.id === 'a')!.ai, false);
});

test('what’s sent keeps the marks and how long a delay is, and drops what makes no sense', () => {
  const step = (marks: unknown, secs: unknown) => cleanBreakouts([{ id: 'a', name: 'A', slots: [{ label: 'P1', steps: [{ beat: 1, x: 22, y: 98, path: [3.2, 46, 22, 98], marks, shots: [{ a: 0, b: 0, tx: 100, ty: 50, still: true, secs }] }] }] }])[0].slots[0].steps[0];
  const sent = [{ k: 'dive', at: 0.4 }, { k: 'run', at: 0.7 }, { k: 'slide', at: 1 }];
  assert.deepEqual(step(sent, 1.5).marks, sent);
  assert.equal(step(sent, 1.5).shots![0].secs, 1.5);
  const bad = step([{ k: 'fly', at: 0.5 }, { k: 'dive', at: 7 }, null], 'long');
  assert.ok(!('marks' in bad) && !('secs' in bad.shots![0]));
});
