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
