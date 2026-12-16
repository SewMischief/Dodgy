import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODY, EDGE, MINI_W, SLIDE_H, SLIDE_W, containRect, coverCrop, miniRect, slideNames } from './layout.ts';

test('an iPad-shaped 3D view fills the slide body without stretching', () => {
  const c = coverCrop(2220, 1668, BODY.w, BODY.h);
  assert.ok(Math.abs(c.w / c.h - BODY.w / BODY.h) < 1e-9, 'same shape as the slide body');
  assert.equal(c.w, 2220, 'keeps the full width');
  assert.ok(c.y > 0 && c.y + c.h < 1668, 'cut at the top and bottom');
  assert.ok(c.y > 1668 - c.y - c.h, 'more of the cut comes off the sky than the field');
});

test('a wide phone view is cut at the sides, evenly', () => {
  const c = coverCrop(2556, 1179, BODY.w, BODY.h);
  assert.equal(c.h, 1179);
  assert.ok(Math.abs(c.x - (2556 - c.w) / 2) < 1e-9);
});

test('the 2D layout fits whole inside the body', () => {
  const r = containRect(1500, 1200, BODY);
  assert.ok(r.x >= 0 && r.y >= BODY.y && r.x + r.w <= SLIDE_W + 1e-9 && r.y + r.h <= SLIDE_H + 1e-9);
  assert.ok(Math.abs(r.w / r.h - 1.25) < 1e-9, 'not stretched');
});

test('the minimap sits in the bottom right corner, its own shape', () => {
  const m = miniRect(452, 362);
  assert.equal(m.w, MINI_W);
  assert.equal(m.x + m.w, SLIDE_W - EDGE);
  assert.equal(m.y + m.h, SLIDE_H - EDGE);
  assert.ok(Math.abs(m.w / m.h - 452 / 362) < 1e-9);
});

test('slide file names are numbered and safe', () => {
  assert.deepEqual(slideNames('World Cup 2026!', 2), ['World-Cup-2026-slide-1.jpg', 'World-Cup-2026-slide-2.jpg']);
  assert.deepEqual(slideNames('', 1), ['field-slide-1.jpg']);
});
