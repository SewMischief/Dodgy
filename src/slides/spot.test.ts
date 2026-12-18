import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutKey, spotLink, spotToText, spotWords, textToSpot, type Spot } from './spot.ts';

const b = (typeId: string, x: number, y: number, rot = 0) => ({ id: Math.random().toString(), typeId, x, y, rot, orientation: 'standing' as const });

test('a layout and its imported copy get the same key; moving a bunker changes it', () => {
  const a = [b('can', 10, 20), b('dorito', 75, 30, 90)];
  const copy = [b('dorito', 75, 30, 450), b('can', 10, 20)];
  assert.equal(layoutKey({ bunkers: a }), layoutKey({ bunkers: copy }));
  assert.notEqual(layoutKey({ bunkers: a }), layoutKey({ bunkers: [b('can', 11, 20), b('dorito', 75, 30, 90)] }));
});

test('a slide link round-trips the spot, rounded to a tenth of a foot and whole degrees', () => {
  const s: Spot = { key: 'abc1234', view: 'walk', x: 22.34, y: 61.06, eye: 5.61, yaw: -91.4, pitch: -6.6 };
  const link = spotLink(s, 'https://example.org/fieldday/#old');
  assert.equal(link, 'https://example.org/fieldday/#spot=abc1234_w_22.3_61.1_5.6_-91_-7');
  assert.deepEqual(textToSpot(link), { key: 'abc1234', view: 'walk', x: 22.3, y: 61.1, eye: 5.6, yaw: -91, pitch: -7 });
  assert.equal(textToSpot(spotToText({ ...s, view: 'top' }))?.view, 'top');
  assert.equal(textToSpot(spotToText({ ...s, view: 'flat' }))?.view, 'flat');
});

test('anything that is not a spot is turned away, and wild numbers are kept on the field', () => {
  for (const t of ['', 'https://x.org/#', '#spot=', '#spot=abc_w_1_2_3_4', '#spot=abc_q_1_2_3_4_5', '#spot=ABC!_w_1_2_3_4_5', '#spot=abc_w_1_2_x_4_5']) assert.equal(textToSpot(t), null, t);
  const s = textToSpot('#spot=abc_w_9999_-9999_0_10_500');
  assert.deepEqual([s?.x, s?.y, s?.eye, s?.pitch], [210, -60, 0.5, 90]);
});

test('the slide card says how you were standing', () => {
  const s: Spot = { key: 'k', view: 'walk', x: 0, y: 0, eye: 5.6, yaw: 0, pitch: 0 };
  assert.equal(spotWords(s), 'Seen standing, 5.6 ft');
  assert.equal(spotWords({ ...s, eye: 3.5 }), 'Seen kneeling, 3.5 ft');
  assert.equal(spotWords({ ...s, eye: 1.2 }), 'Seen lying down, 1.2 ft');
  assert.equal(spotWords({ ...s, view: 'top' }), 'Seen from straight above');
});
