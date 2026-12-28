import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pinched, zoomed } from './zoom.ts';

const flat = { w: 400, h: 320, scale: 2.5, ox: 12.5, oy: 10 };
const onEnd = { w: 372, h: 462, scale: 3, ox: 6, oy: 456, turn: true };

test('the spot between two fingers stays under them', () => {
  for (const base of [flat, onEnd]) {
    const v = pinched(base, base, { x: 200, y: 160, d: 100 }, { x: 210, y: 170, d: 200 });
    const f = zoomed(base, v);
    assert.equal(f.scale, base.scale * 2);
    assert.ok(Math.abs((200 - base.ox) / base.scale - (210 - f.ox) / f.scale) < 1e-9);
    assert.ok(Math.abs((160 - base.oy) / base.scale - (170 - f.oy) / f.scale) < 1e-9);
  }
});

test('the field can’t be pulled off the glass, and pinching all the way in shows all of it', () => {
  const f = zoomed(flat, { z: 2, ox: 5000, oy: -5000 });
  assert.deepEqual([f.ox, f.oy], [12, 320 - 12 - 600]);
  const t = zoomed(onEnd, { z: 2, ox: 0, oy: 5000 });
  assert.equal(t.oy - 900, 12);
  assert.equal(pinched(flat, zoomed(flat, { z: 2, ox: 0, oy: 0 }), { x: 0, y: 0, d: 200 }, { x: 0, y: 0, d: 80 }), null);
  assert.equal(zoomed(flat, null), flat);
});
