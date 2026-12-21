import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NXL_AVERAGE, NXL_CUT, NXL_RECTS, fixOldNxl, nxlSource } from './nxlFit.ts';
import { FIELD_LENGTH, FIELD_WIDTH, type Backdrop } from './types.ts';

test('a cut NXL field has the exact shape of the field, so one zoom fits both ways', () => {
  assert.equal(NXL_CUT.w / NXL_CUT.h, FIELD_LENGTH / FIELD_WIDTH);
});

test('every built-in map has its own measured field, near the average and about 3.05 px per foot', () => {
  for (const [id, r] of Object.entries(NXL_RECTS)) {
    for (const f of [r.grid, r.clean]) {
      const pxPerFtX = (f.x1 - f.x0) / FIELD_LENGTH;
      const pxPerFtY = (f.y1 - f.y0) / FIELD_WIDTH;
      assert.ok(Math.abs(pxPerFtX - pxPerFtY) < 0.02, id);
      for (const k of ['x0', 'y0', 'x1', 'y1'] as const) assert.ok(Math.abs(f[k] - NXL_AVERAGE[k]) < 2.5, `${id} ${k}`);
    }
  }
});

test('the cut scales with the picture', () => {
  const r = NXL_RECTS['world-cup'].grid;
  assert.deepEqual(nxlSource(560, r), { sx: r.x0, sy: r.y0, sw: r.x1 - r.x0, sh: r.y1 - r.y0 });
  assert.equal(nxlSource(1120, r).sx, r.x0 * 2);
});

// The bug (Goldy, Dec 20): the old fixed cut put the map's grid lines up to about 7 inches off our lines.
const oldBd = (w = 457, h = 367): Backdrop => ({ photo: 'p', w, h, x: 75, y: 60, ftPerPx: 150 / w, rot: 0, fade: 0.3, set: true, nxl: true });
/** Where a map pixel (old cut started at 45.5, 46.5) lands on the field, in feet. */
function landsAt(bd: Backdrop, mx: number, my: number) {
  const k = bd.w / 457;
  const px = (mx - 45.5) * k;
  const py = (my - 46.5) * (bd.h / 367);
  return [bd.x + (px - bd.w / 2) * bd.ftPerPx, bd.y + (py - bd.h / 2) * bd.ftPerPx];
}

test('an old NXL underlay is moved so the average map grid lands on our lines', () => {
  for (const bd of [oldBd(), oldBd(1306, 1049)]) {
    const fixed = fixOldNxl(bd);
    assert.notEqual(fixed, bd);
    const r = NXL_AVERAGE;
    const [x0, y0] = landsAt(fixed, r.x0, r.y0);
    const [x1, y1] = landsAt(fixed, r.x1, r.y1);
    // Every outside line within an inch (an old picture has one zoom for both ways).
    assert.ok(Math.abs(x0) < 0.08 && Math.abs(x1 - FIELD_LENGTH) < 0.08, `${x0} ${x1}`);
    assert.ok(Math.abs(y0) < 0.08 && Math.abs(y1 - FIELD_WIDTH) < 0.08, `${y0} ${y1}`);
    // Fixing twice changes nothing more.
    assert.equal(fixOldNxl(fixed), fixed);
  }
});

test('new cuts, moved underlays, and ordinary photos are left alone', () => {
  const fresh: Backdrop = { ...oldBd(NXL_CUT.w, NXL_CUT.h) };
  assert.equal(fixOldNxl(fresh), fresh);
  const moved = { ...oldBd(), x: 76 };
  assert.equal(fixOldNxl(moved), moved);
  const photo = { ...oldBd(), nxl: undefined };
  assert.equal(fixOldNxl(photo), photo);
});
