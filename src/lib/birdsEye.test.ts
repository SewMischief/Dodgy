import { test } from 'node:test';
import assert from 'node:assert/strict';
import { birdsEyeFrame } from './birdsEye.ts';

const T = Math.tan((70 * Math.PI) / 360);
// Where on screen (px from the top) a point `ft` feet along the field from its middle lands, upright phone.
const at = (w: number, h: number, f: { height: number; up: number }, ft: number) => h / 2 - ((ft + f.up) * h) / (2 * f.height * T);

// Field Day review FD-R4 (Dec 19): on an upright iPhone the joystick covered the bottom of the bird's-eye field.
test('upright phone: the whole field sits between the top row and the joystick', () => {
  const [w, h] = [390, 664];
  const band = { top: 66, bottom: 200 };
  const f = birdsEyeFrame(w, h, 70, 150, 120, band, 150);
  assert.ok(at(w, h, f, 75) >= band.top, 'far end below the top row');
  assert.ok(at(w, h, f, -75) <= h - band.bottom, 'near end above the joystick');
  // ...and across, it still fits the screen's width.
  assert.ok((120 * w) / (2 * f.height * T * (w / h)) <= w);
});

test('sideways screens keep the old framing (no band, no shift)', () => {
  const f = birdsEyeFrame(1194, 834, 70, 150, 120, { top: 66, bottom: 200 }, 150);
  assert.equal(f.up, 0);
  assert.equal(f.height, Math.max(150, (120 * 1.1) / (2 * T), (150 * 1.1) / (2 * T * (1194 / 834))));
});

// Review RV2 (Dec 22): on a sideways iPhone the joystick and height stick covered the left end of the Overhead field.
test('sideways phone: the whole field sits to the right of the joystick and height stick', () => {
  const [w, h] = [667, 375];
  const band = { top: 0, bottom: 0, left: 230 };
  const f = birdsEyeFrame(w, h, 70, 150, 120, band, 150);
  // Screen x of a point `ft` feet along the field (sideways, the field runs across the screen).
  const x = (ft: number) => w / 2 + ((ft + f.right) * h) / (2 * f.height * T);
  assert.ok(x(-75) >= band.left, `near end (${x(-75)}) right of the joystick`);
  assert.ok(x(75) <= w, `far end (${x(75)}) on screen`);
  assert.equal(f.up, 0);
});

test('a wide left band never squeezes the field below two thirds of the screen', () => {
  const f = birdsEyeFrame(667, 375, 70, 150, 120, { top: 0, bottom: 0, left: 600 }, 150);
  const g = birdsEyeFrame(667, 375, 70, 150, 120, { top: 0, bottom: 0, left: 667 / 3 }, 150);
  assert.equal(f.height, g.height);
});

test('sticks swapped to the right: the same framing, mirrored', () => {
  const frame = (band: { left?: number; right?: number }) => birdsEyeFrame(667, 375, 70, 150, 120, { top: 0, bottom: 0, ...band }, 150);
  const [a, b] = [frame({ left: 230 }), frame({ right: 230 })];
  assert.equal(b.height, a.height);
  assert.equal(b.right, -a.right);
});
