import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import '../../scripts/test-device.mjs';
import type { PlacedBunker } from './types.ts';
import type { Breakout } from '../track/types.ts';

const { FIXED, settle, toTrue, untouched, versionsOf } = await import('./trueLayouts.ts');
const { trueLayouts } = await import('./trueLayoutsStep.ts');
const { STARTUP_STEPS, TRUE_LAYOUTS } = await import('./startupSteps.ts');
const { DEFAULT_LIBRARY, footprintRadius, typeById } = await import('./library.ts');
const { loadLayout, saveLayout } = await import('./store.ts');
const { loadBreakouts, saveBreakouts } = await import('../track/store.ts');
const { bunkerFor } = await import('../track/bunkerSpots.ts');
const { firstBunkers, NXL_2026_LAYOUTS } = await import('./nxlLayouts.ts');
const { mirrorHalf } = await import('./mirror.ts');
const { nxlLayout } = await import('./seedNxl2026.ts');

const n = NXL_2026_LAYOUTS[0];
/** As first built in, whatever fixes it has had since. */
const fresh = () => ({ ...nxlLayout(n, 1000), bunkers: firstBunkers(n) });
const at = (bunkers: PlacedBunker[], x: number, y: number) =>
  bunkerFor(x, y, bunkers.map((b) => ({ id: b.id, x: b.x, y: b.y, r: footprintRadius(typeById(DEFAULT_LIBRARY, b.typeId)!, b.orientation) })));
const start = fresh().bunkers;
const pick = (typeId: string, k = 0) => start.filter((b) => b.typeId === typeId && b.x < 70)[k];
const [moved, gone, swapped] = [pick('dorito'), pick('can'), pick('temple')];

/** As Goldy might send it: one moved 9 ft, one taken out, one swapped for another kind (a new id), and one added. */
const fix = [
  ...start.filter((b) => b.id !== gone.id && b.id !== swapped.id).map((b) => (b.id === moved.id ? { ...b, x: b.x - 9 } : b)),
  { id: 'new-maya', typeId: 'maya', x: swapped.x + 1, y: swapped.y, rot: 0, orientation: 'upright' as const },
  { id: 'new-pin', typeId: 'pin', x: 70, y: 60, rot: 0, orientation: 'upright' as const },
];

test('a swapped bunker keeps its id and name, a new one gets its own, and one taken out is gone', () => {
  const out = settle(start.map((b) => (b.id === swapped.id ? { ...b, name: 'God' } : b)), fix);
  const maya = out.find((b) => b.id === swapped.id)!;
  assert.deepEqual([maya.typeId, maya.name], ['maya', 'God']);
  assert.ok(out.some((b) => b.id === 'new-pin') && !out.some((b) => b.id === gone.id || b.id === 'new-maya'));
  assert.equal(new Set(out.map((b) => b.id)).size, out.length);
});

test('a copy with a bunker moved, added, or taken out is theirs; names, colors, and stakes don’t count', () => {
  const v = versionsOf(start, [fix]);
  assert.equal(toTrue(start.map((b, i) => (i ? b : { ...b, x: b.x + 1 })), v), null);
  assert.equal(toTrue(start.slice(1), v), null);
  assert.equal(toTrue([...start, { ...start[0], id: 'mine' }], v), null);
  const out = toTrue(start.map((b) => (b.id === moved.id ? { ...b, name: 'Ours', body: '#123456', set: true } : b)), v)!;
  const b = out.find((x) => x.id === moved.id)!;
  assert.deepEqual([b.x, b.name, b.body, b.set], [moved.x - 9, 'Ours', '#123456', true]);
  assert.equal(toTrue(out, v), null, 'running it again changes nothing');
});

test('a device that missed a fix goes straight to the newest', () => {
  const second = fix.map((b) => (b.id === 'new-pin' ? { ...b, y: 64 } : b));
  const v = versionsOf(start, [fix, second]);
  for (const old of v.slice(0, -1)) assert.ok(untouched(toTrue(old, v)!, v.at(-1)!));
});

const run = (id: string, steps: Breakout['slots'][number]['steps']): Breakout => ({ id, layoutId: n.id, name: id, slots: [{ label: '1', steps }], updatedAt: 1 });

test('on a device: saved breakouts, lanes, and notes stay with their bunkers', async () => {
  const still = pick('dorito', 1);
  const note = { id: 'n', text: 'Bounce off this', at: 1, about: { id: swapped.id } };
  const marks = [
    { id: 'lane', layer: 'lane' as const, points: [moved.x - 2, moved.y, 120, 60] },
    { id: 'plan', layer: 'breakout' as const, points: [2, 60, moved.x, moved.y + 2, still.x, still.y] },
  ];
  await saveLayout({ ...fresh(), marks, notes: [note as never] });
  const there = { beat: 1, x: moved.x - 2, y: moved.y + 1, path: [2, 60, 15, 40, moved.x - 2, moved.y + 1], shots: [{ a: 0, b: 1, tx: swapped.x, ty: swapped.y }] };
  await saveBreakouts(n.id, [
    run('to-moved', [there, { beat: 2, x: still.x, y: still.y, path: [there.x, there.y, 40, 20, still.x, still.y] }]),
    run('to-swapped', [{ beat: 1, x: swapped.x, y: swapped.y }]),
    run('to-gone', [{ beat: 1, x: gone.x, y: gone.y }]),
  ]);

  await trueLayouts(DEFAULT_LIBRARY, { [n.id]: [fix] });

  const l = (await loadLayout(n.id))!;
  const where = (x: number, y: number) => at(l.bunkers, x, y);
  const [a, b, c] = ['to-moved', 'to-swapped', 'to-gone'];
  const saved = Object.fromEntries((await loadBreakouts(n.id)).map((x) => [x.id, x]));
  const [one, two] = saved[a].slots[0].steps;
  assert.deepEqual([where(one.x, one.y), where(two.x, two.y)], [moved.id, still.id]);
  assert.deepEqual(one.path, [2, 60, 15, 40, one.x, one.y], 'the route still ends where the run does');
  assert.deepEqual(two.path, [one.x, one.y, 40, 20, still.x, still.y], 'and the next one starts there');
  assert.equal(where(one.shots![0].tx, one.shots![0].ty), swapped.id);
  assert.equal(where(saved[b].slots[0].steps[0].x, saved[b].slots[0].steps[0].y), swapped.id);
  assert.deepEqual(saved[c], run(c, [{ beat: 1, x: gone.x, y: gone.y }]), 'a spot whose bunker is gone stays where it was drawn');
  const [lane, plan] = l.marks!;
  assert.equal(where(lane.points[0], lane.points[1]), moved.id);
  assert.deepEqual(lane.points.slice(2), [120, 60]);
  assert.deepEqual([where(plan.points[2], plan.points[3]), where(plan.points[4], plan.points[5])], [moved.id, still.id]);
  assert.ok(l.bunkers.some((x) => x.id === (l.notes![0] as unknown as typeof note).about.id));
});

test('on a device: a copy someone edited isn’t touched at all', async () => {
  const mine = { ...fresh(), bunkers: start.map((b, i) => (i ? b : { ...b, x: b.x + 1 })) };
  await saveLayout(mine);
  const was = [run('mine', [{ beat: 1, x: moved.x, y: moved.y }])];
  await saveBreakouts(n.id, was);
  await trueLayouts(DEFAULT_LIBRARY, { [n.id]: [fix] });
  assert.deepEqual(await loadLayout(n.id), mine);
  assert.deepEqual(await loadBreakouts(n.id), was);
});

test('World Cup 2026 takes a fix too', async () => {
  const { seedWorldCup2026, wc26Start, WC26_LAYOUT_ID, fillWorldCup2026Layout } = await import('../track/seedWorldCup2026.ts');
  await seedWorldCup2026();
  await fillWorldCup2026Layout();
  await saveLayout({ ...(await loadLayout(WC26_LAYOUT_ID))!, bunkers: wc26Start() });
  assert.ok(untouched((await loadLayout(WC26_LAYOUT_ID))!.bunkers, wc26Start()));
  await trueLayouts(DEFAULT_LIBRARY, { [WC26_LAYOUT_ID]: [wc26Start().slice(0, -1)] });
  assert.equal((await loadLayout(WC26_LAYOUT_ID))!.bunkers.length, 50);
});

test('every fix reaches devices once, and carries only bunkers', () => {
  assert.equal(TRUE_LAYOUTS, Object.values(FIXED).flat().length, 'raise TRUE_LAYOUTS with each new true layout');
  const dir = new URL('./trueLayouts/', import.meta.url);
  let files: string[] = [];
  try { files = readdirSync(dir); } catch { /* none yet */ }
  const ok = ['id', 'typeId', 'x', 'y', 'rot', 'orientation', 'flip', 'over', 'twinId', 'set'];
  for (const f of files) for (const b of JSON.parse(readFileSync(new URL(f, dir), 'utf8'))) assert.deepEqual(Object.keys(b).filter((k) => !ok.includes(k)), [], f);
});

test('fixes go in after closed tournaments’ layouts are back, so a device away for long gets them too', () => {
  const at = (once: string) => STARTUP_STEPS.findIndex((s) => s.once?.startsWith(once));
  assert.ok(at('closed-layouts-out') >= 0 && at('closed-layouts-out') < at('true-layouts-'));
  assert.ok(STARTUP_STEPS[at('true-layouts-')].after?.includes('closed-layouts-out'));
});

test('a device that had the others gets the European Championships once, and one someone deleted stays gone', async () => {
  const { seedNxl2026 } = await import('./seedNxl2026.ts');
  const { deleteLayout } = await import('./store.ts');
  const europe = NXL_2026_LAYOUTS.find((l) => l.name.startsWith('European'))!;
  for (const l of NXL_2026_LAYOUTS) await deleteLayout(l.id);
  await seedNxl2026(false, europe.id);
  const have = await Promise.all(NXL_2026_LAYOUTS.map(async (l) => ((await loadLayout(l.id)) ? l.name : '')));
  assert.deepEqual(have.filter(Boolean), ['European Championships 2026']);
  const got = (await loadLayout(europe.id))!;
  assert.equal(got.bunkers.length, 54);
  assert.deepEqual([got.event!.place, got.event!.start, got.event!.end], ['Dreux, France', '2026-09-03', '2026-09-06']);
  // Goldy's file had the clover on the 50 twice, mirrored onto itself: it's one.
  assert.equal(got.bunkers.filter((b) => b.typeId === 'clover' && b.y > 60).length, 1);
  const step = STARTUP_STEPS.find((s) => s.once === 'nxl-2026-europe');
  assert.deepEqual(step?.after, ['nxl-2026-layouts']);
});
