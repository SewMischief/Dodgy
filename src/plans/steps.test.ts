import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Breakout, Point } from '../track/types';
import type { Content } from './parts';

const { fields } = await import('./fields.ts');
const { needsOf, NEEDS, NEEDS_STEPS } = await import('./format.ts');
const { made } = await import('../lib/version.ts');
const { breakoutEvents, breakoutFromPoint } = await import('../track/logic.ts');

const drawn = {
  id: 'b', name: 'Fast', own: true,
  slots: [{ label: 'Snake', steps: [
    { beat: 1, x: 40, y: 100, path: [3.2, 46, 20, 90, 40, 100], shots: [{ a: 0, b: 0, tx: 140, ty: 46, still: true }, { a: 0.5, b: 0.8, tx: 120, ty: 90 }] },
    { beat: 2, x: 40, y: 100, shots: [{ a: 0, b: 0, tx: 110, ty: 100, still: true }] },
  ] }, { label: 'Old', steps: [{ beat: 1, x: 20, y: 30, tx: 90, ty: 30, shooting: true, fire: true, burst: [0.2, 0.4] }] }],
};
const empty = { bunkers: [], zones: [], marks: [], notes: [] };

test('drawn routes, every shot, delays, and older shots survive sending, opening, and saving a plan', async () => {
  const sent = JSON.parse(JSON.stringify(fields.pack({ ...empty, breakouts: [drawn] })));
  const opened = fields.open(sent) as Content;
  assert.deepEqual(opened.breakouts, [drawn]);
  await fields.write('copy', 'Copy', opened);
  assert.deepEqual(((await fields.read('copy'))!.content as Content).breakouts, [drawn]);
});

test('broken step details from a plan are left out, and the step stays', () => {
  const steps = [{ beat: 1, x: 5, y: 5, path: [1, 2, 'x'], shots: [{ a: 4, b: 0, tx: 1, ty: 1 }, null, { a: 0, b: 1, tx: 9, ty: 9, extra: 1 }] }];
  const { breakouts } = fields.open({ ...empty, breakouts: [{ id: 'b', name: 'B', own: 'yes', slots: [{ label: 'P', steps }] }] }) as Content;
  assert.deepEqual(breakouts, [{ id: 'b', name: 'B', slots: [{ label: 'P', steps: [{ beat: 1, x: 5, y: 5, shots: [{ a: 0, b: 1, tx: 9, ty: 9 }] }] }] }]);
});

test('only a plan with the new steps needs the new Dodgy, so an older one can’t drop them quietly', () => {
  assert.equal(needsOf({ breakouts: [drawn] }), NEEDS_STEPS);
  assert.equal(needsOf({ breakouts: [{ id: 'b', name: 'B', slots: [drawn.slots[1]] }] }), NEEDS);
  assert.equal(needsOf({}), NEEDS);
});

test('starting a point from a breakout logs the drawn run and each shot from where it was fired, on either end', () => {
  const b = { ...drawn, layoutId: 'l', updatedAt: 0 } as Breakout;
  const evs = breakoutEvents(b, 'A', 'left', ['p1', 'p2']);
  const p1 = evs.filter((e) => e.player === 'p1');
  assert.deepEqual(p1.map((e) => [e.beat, e.kind]), [[1, 'aim'], [1, 'move'], [1, 'aim']], 'the delay comes first, and only their first step is the breakout');
  assert.deepEqual([p1[0].x, p1[0].y], [3.2, 46]);
  assert.deepEqual(p1[1].path, drawn.slots[0].steps[0].path);
  assert.ok(p1[1].shooting && p1[2].y > 60 && p1[2].y < 100);
  assert.deepEqual(evs.filter((e) => e.player === 'p2').map((e) => [e.kind, +e.x.toFixed(2), e.tx]), [['move', 20, undefined], ['aim', 8.24, 90], ['aim', 20, 90]], 'an older one: shooting on the run, then standing');
  const right = breakoutEvents(b, 'B', 'right', ['p1']);
  assert.deepEqual([right[1].x, right[1].path?.[0]], [110, 146.8]);
});

test('a point started from a breakout with a delay saves back as one step that still runs', () => {
  const b = { ...drawn, layoutId: 'l', updatedAt: 0 } as Breakout;
  const point = { id: 'p', lineupA: ['p1'], lineupB: [], sideA: 'left', events: breakoutEvents(b, 'A', 'left', ['p1']) } as unknown as Point;
  const steps = breakoutFromPoint(point, 'A', 'Us', 'l', 'Saved')!.slots[0].steps;
  assert.deepEqual(steps.map((s) => [s.beat, s.x, s.y]), [[1, 40, 100]]);
});

test('only a file with the new steps is refused by an older Dodgy', () => {
  assert.equal(made([drawn]).data, 2);
  assert.equal(made([{ slots: [drawn.slots[1]] }]).data, 1);
  assert.equal(made().data, 1);
});

test('a layout’s own start boxes go along with a plan, a code, and a file', async () => {
  const { hormesis2023 } = await import('../lib/duelLayouts.ts');
  const { codeToLayout, layoutToCode } = await import('../lib/share.ts');
  const { cleanLayout } = await import('../lib/importCheck.ts');
  const l = hormesis2023();
  const plan = fields.open(JSON.parse(JSON.stringify(fields.pack({ ...empty, bunkers: l.bunkers, startBoxes: l.startBoxes, breakouts: [] })))) as Content;
  await fields.write('duel', 'Duel', plan);
  assert.deepEqual(((await fields.read('duel'))!.content as Content).startBoxes, l.startBoxes);
  assert.deepEqual(codeToLayout(layoutToCode(l)).startBoxes, l.startBoxes);
  assert.deepEqual(cleanLayout(l)!.startBoxes, l.startBoxes);
  // Any other layout has nothing new in it.
  assert.ok(!('startBoxes' in codeToLayout(layoutToCode({ ...l, startBoxes: undefined }))));
  assert.ok(!('startBoxes' in cleanLayout({ ...l, startBoxes: { left: 1 } })!));
});
