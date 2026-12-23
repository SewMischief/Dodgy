// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import outlines from './shapes/outlines.json' with { type: 'json' };

/** Goldy's real sizes (Dec 22), in inches: length, height, and width at the fattest spot. */
const SIZES = {
  'mini-brick-full': [48, 74, 36],
  'mini-wall-full': [95, 60, 34],
  'giant-wedge-full': [67.2, 92.4, 72],
  'giant-brick-full': [124, 63, 72],
  'maya-temple-full': [64.8, 86, 64.8],
  'snake-beam-full': [120, 30, 27.3],
  'pin-full': [35, 65, 35],
  'temple-full': [61.9, 61, 61.9],
};

for (const [id, inches] of Object.entries(SIZES)) {
  test(`${id} is Goldy's measured size`, () => {
    outlines[id as keyof typeof SIZES].size.forEach((mm, i) => assert.ok(Math.abs(mm / 25.4 - inches[i]) < 0.1, `${mm / 25.4} in, not ${inches[i]}`));
  });
}
