// Goldy's measured sizes (Dec 22). library.ts can't load here (it imports JSON), so its rows are read as text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bodySize } from './belly.ts';

const lib = readFileSync(new URL('./library.ts', import.meta.url), 'utf8').split('\n');
const row = (id: string) => lib.find((l) => l.includes(`{ id: '${id}',`))!.replace(/belly: \{.*?\}, /, '');
/** A size typed in a bunker's row, such as `width: 35 / 12`. The last one wins, as it does in the app. */
const ft = (id: string, key: string) => {
  const m = [...row(id).matchAll(new RegExp(`${key}: (\\d+)(?: / (\\d+))?[, ]`, 'g'))].at(-1)!;
  return +m[1] / +(m[2] ?? 1);
};
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.02, `${a} is not ${b}`);

test('bunkers are the sizes Goldy measured', () => {
  near(ft('brick', 'height'), 6 + 2 / 12);
  near(ft('brick', 'width'), 3);
  near(ft('brick', 'length'), 4);
  near(ft('pin', 'length'), 35 / 12);
  near(ft('pin', 'width'), 35 / 12);
  near(ft('pin', 'height'), 5 + 5 / 12);
  near(ft('miniwall', 'width'), 3);
  near(ft('giantwedge', 'width'), 6);
  near(ft('giantwedge', 'height'), 7 + 11 / 12);
  near(ft('wedge', 'width'), 4);
  assert.match(row('wedge'), /length: 4\.5,/);
  near(ft('dorito', 'width'), 7);
  near(ft('dorito', 'height'), 7);
  near(ft('giantbrick', 'width'), 6);
  near(ft('giantbrick', 'length'), 10 + 4 / 12);
  near(ft('temple', 'height'), 5 + 1 / 12);
  near(ft('maya', 'height'), 7 + 2 / 12);
  assert.match(row('clover'), /height: 4\.5,/);
});

test('the body leaves out the swell, so corners and snap dots stay put', () => {
  const b = bodySize({ length: 124 / 12, width: 6, belly: { length: 4 / 12, width: 0.5 } });
  near(b.length, 10);
  near(b.width, 5.5);
  const plain = { length: 4, width: 3 };
  assert.equal(bodySize(plain), plain);
});

// [shape file, full size, body size] in feet, length then width.
for (const [id, full, body] of [
  ['giant-wedge-full', [5.6, 6], [5.6, 4.6]],
  ['mini-wedge-full', [4.5, 4], [4.5, 3]],
  ['giant-brick-full', [124 / 12, 6], [10, 5.5]],
  ['mini-wall-full', [7.9, 3], [7.9, 2.7]],
] as const) {
  test(`${id} reaches full size at its fattest spot only`, () => {
    const { q, position: P } = JSON.parse(readFileSync(new URL(`./shapes/${id}.json`, import.meta.url), 'utf8'));
    let widest = 0;
    let base = 0;
    for (let i = 0; i < P.length; i += 3) {
      const z = (Math.abs(P[i + 2]) / q) * full[1] * 2;
      widest = Math.max(widest, z);
      if (P[i + 1] < 0.02 * q) base = Math.max(base, z);
    }
    assert.ok(Math.abs(widest - full[1]) < 0.05, `fattest spot ${widest}`);
    assert.ok(base <= body[1] + 0.02, `the ground edge stays on the body: ${base}`);
  });
}

test('the giant wedge is taller in its straight part only: the slant keeps its shape (Goldy, Dec 22)', () => {
  const { side } = JSON.parse(readFileSync(new URL('./shapes/outlines.json', import.meta.url), 'utf8'))['giant-wedge-full'];
  // How far below the peak the slant is (ft), a few places along it.
  const below = (x: number) => {
    for (let i = 0; i < side.length; i += 2) {
      const [x0, y0, x1, y1] = [0, 1, 2, 3].map((k) => side[(i + k) % side.length]);
      if (y0 > 0.05 && x0 !== x1 && (x0 - x) * (x1 - x) <= 0) return (0.5 - y0 - ((y1 - y0) * (x - x0)) / (x1 - x0)) * (95 / 12);
    }
    return NaN;
  };
  // As they were at 7.7 ft tall.
  for (const [x, ft] of [[-0.4, 2.73], [-0.3, 1.99], [-0.2, 1.39], [0, 0.43]]) near(below(x), ft);
});

test('the mini wedge is longer in the box behind its slant only (Goldy, Jan 1)', () => {
  const { side } = JSON.parse(readFileSync(new URL('./shapes/outlines.json', import.meta.url), 'utf8'))['mini-wedge-full'];
  // How far back from the front the slant is (ft), at a few heights around the middle.
  const back = (y: number) => {
    for (let i = 0; i < side.length; i += 2) {
      const [x0, y0, x1, y1] = [0, 1, 2, 3].map((k) => side[(i + k) % side.length]);
      if (x0 < 0.1 && y0 !== y1 && (y0 - y) * (y1 - y) <= 0) return (x0 + ((x1 - x0) * (y - y0)) / (y1 - y0) + 0.5) * 4.5;
    }
    return NaN;
  };
  // As they were at 3.5 ft long.
  for (const [y, ft] of [[0.1, 0.24], [0.2, 0.54], [0.3, 0.96], [0.4, 1.46]]) near(back(y), ft);
});

test("the big Dorito's back snap dots sit on its 3D corners (Goldy, Dec 22: they were 3 in inside)", () => {
  const nums = (file: string, name: string) => {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    const line = src.slice(src.indexOf(`const ${name}`)).match(/^ {2}dorito: (.*),$/m)![1];
    return line.match(/-?[\d.]+(?: \/ 12)?/g)!.map((v) => parseFloat(v) / (v.includes('/') ? 12 : 1));
  };
  // Drawn corner, nudged to the 3D model, then in to the dot: x then y, for one back corner.
  const fit = nums('./library.ts', 'TRIANGLE_FIT').slice(2, 4);
  const inset = nums('./edit.ts', 'CORNER_INSET').slice(2, 4);
  const side = 7.6;
  const dot = [-side / Math.sqrt(3) / 2 + fit[0] + inset[0], side / 2 + fit[1] + inset[1]];
  const { q, position: P } = JSON.parse(readFileSync(new URL('./shapes/dorito-full.json', import.meta.url), 'utf8'));
  let corner = [0, 0];
  for (let i = 0; i < P.length; i += 3) {
    const at = [(P[i] / q) * side, (P[i + 2] / q) * ft('dorito', 'width')];
    if (at[1] > corner[1]) corner = at;
  }
  const inside = corner[1] - dot[1];
  assert.ok(inside >= 0 && inside < 1 / 12, `the dot is ${(inside * 12).toFixed(1)} in inside the corner`);
});
